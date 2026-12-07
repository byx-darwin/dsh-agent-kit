# ncgo Agent Worker

Worker 在 dsh Profile 里常驻运行。ncgo admin 发布 `agent_task` 后，Authority 把事件写进 PostgreSQL，经 BFF WebSocket 下发。Worker 等到 ACK 获得服务端确认，再让 Claude Code 或 Codex 做一次只读分析，将校验后的 `summary`、`evidence`、`needsHumanReview` 回传。Authority 确认回传后，数据库记录进入 `completed`。

## 1. 准备隔离的 ncgo 工作区

使用 `ncgo-templates` 的固定提交 [`f19e0e2`](https://github.com/byx-darwin/ncgo-templates/commit/f19e0e201e46808ed7faa1ac9e55dfb78b86c932)。按该提交的 [Quick Start](https://github.com/byx-darwin/ncgo-templates/blob/f19e0e201e46808ed7faa1ac9e55dfb78b86c932/micro-admin/README.md#quick-start) 新建工作区，生成 `authority` 和 `admin`，启动 PostgreSQL 与 Redis，运行 `make prepare`、数据库迁移和种子脚本。本地生成验证使用 ncgo CLI `740a185`（assets `0.1.34`）。

在生成的 `services/admin/conf/dev/conf.yaml` 启用事件流。种子里的 `agent_worker` 已有 `agent:stream` 和 `agent:publish` 权限。将这套队列专用于示例任务，并保持 BFF 和 Authority 的 `alerts_enabled: false`。当前队列按消费者领取，缺少按事件类型分流的能力。

```yaml
alerts_enabled: false
agent:
  enabled: true
  uid: "00000000-0000-7000-8000-000000000003"
  allowed_cidrs: ["127.0.0.1/32"]
  consumer_id: "ncgo-worker-demo"
  revalidate_seconds: 300
```

给 BFF 进程注入测试用 `AGENT_TOKEN`，按 Quick Start 启动 Authority 和 BFF。给 dsh 进程注入同一个值，变量名为 `NCGO_AGENT_TOKEN`。也可以在 Agent Kit 设置页将 Token 保存到该凭据引用。非本机连接使用 `wss://`，白名单填写 BFF 实际看到的 TCP 来源地址。

## 2. 安装和启用 Worker

以下命令从 Agent Kit 仓库根目录运行，使用独立的 `ncgo-demo` Profile。dsh 和 provider 的版本需配套。示例选用 `0.2.1-rc.2` 的 Claude Code provider，需要先完成其原生鉴权。

```sh
npm ci
npm pack
npm pack ./admin
npm pack ./examples/ncgo-agent-worker

npm install -g @deepseek-ai/dsh@0.2.1-rc.2
dsh --profile ncgo-demo --from-default-profile web --dump-config
dsh plugin --profile ncgo-demo add \
  "$PWD/baoyx-dsh-agent-kit-0.3.0.tgz" \
  "$PWD/baoyx-dsh-agent-kit-admin-0.3.0.tgz" \
  "$PWD/baoyx-dsh-agent-kit-ncgo-example-0.1.0.tgz" \
  @deepseek-ai/cordis@4.0.5 \
  @deepseek-ai/schemastery@3.18.5 \
  @deepseek-ai/dsh-typert-protocol@0.2.1-rc.2 \
  @deepseek-ai/dsh-subagent-claude-code@0.2.1-rc.2
```

把以下内容加到 `ncgo-demo` 的 `cordis.patch.yml`。将 `workspaceDir` 换成 Worker 账户下的空目录。`declaredPermissions` 是对 provider 实际权限的声明。Claude Code 的原生权限配置应禁止写文件、命令和外部写入，并检查用户配置里已有的允许规则。

```yaml
- id: agent-kit-ws
  disabled: false
- id: agent-kit-agent-tasks
  disabled: false
  config:
    workspaceDir: /absolute/path/to/ncgo-demo-tasks
    maxConcurrency: 1
    declaredPermissions:
      claude-code: read-only
- id: subagent-claude-code
  config:
    permissionMode: dontAsk
- id: ncgo-agent-worker
  disabled: false
  config:
    url: ws://127.0.0.1:8080/api/v1/agent/stream
    tokenRef: NCGO_AGENT_TOKEN
    provider: claude-code
    deadlineMs: 120000
    maxInFlight: 2
```

使用 Codex 时，安装 `@deepseek-ai/dsh-subagent-codex@0.2.1-rc.2`，把 `declaredPermissions` 的键和 Worker 的 `provider` 改为 `codex`，将 provider 行改为 `id: subagent-codex`、`permissionMode: never`。为这个 provider 的原生 `config.toml` 设置 `sandbox_mode = "read-only"`。`never` 控制审批，原生只读配置控制执行权限。可通过 provider 的 `env` 指定专用的 Codex 配置目录。[OpenAI 官方配置说明](https://learn.chatgpt.com/docs/config-file/config-reference)

运行 `dsh --profile ncgo-demo --no-open`。安装了 admin 包时，在 Web「设置 → Agent Kit」可看到 `ncgo Agent Worker` 的连接、凭据检查和配置字段。在仓库根目录也可运行 `node admin/bin/dsh-agent-kit.mjs doctor --profile ncgo-demo` 检查静态配置。停用 Worker 后，设置项仍然可见。运行健康状态在 Authority 返回协议消息后变为 `ok`。

## 3. 发布任务并查询结果

在有 `NCGO_AGENT_TOKEN` 的 Bash 或 Zsh 终端发布一条只含测试数据的事件。每次新测试使用新的 `event_id`，重试同一发布请求时复用原 ID。

Worker 只领取 `event_type: agent_task` 且 `reply_required: true` 的事件。`payload_json` 需要包含非空的 `task` 字符串，整个 JSON 字符串最多 16 KiB。

```sh
EVENT_ID="ncgo-demo-$(date +%s)-$$"
jq -n --arg id "$EVENT_ID" '{
  event_id: $id, event_type: "agent_task", source: "worker-demo",
  severity: "info", reply_required: true,
  payload_json: ({task: "分析这条测试记录：三个健康检查里有一个返回 HTTP 503。"} | tojson)
}' | curl -fsS -X POST http://127.0.0.1:8080/internal/v1/agent-events \
  -H 'Content-Type: application/json' \
  -H @<(printf 'X-Agent-Token: %s\n' "$NCGO_AGENT_TOKEN") --data-binary @-
```

在生成的 ncgo 工作区根目录查询同一个 ID。如果另开终端，先设置 `EVENT_ID` 为发布时的值。

```sh
docker compose -f compose.infra.yaml exec -T postgres \
  psql -U postgres -d micro_admin -v event_id="$EVENT_ID" <<'SQL'
SELECT event_id, status, acked_at, completed_at, result,
       retry_count, next_retry_at, last_error
FROM agent_events WHERE event_id = :'event_id';
SQL
```

成功时应看到 `acked_at`、`completed_at`、`status = completed` 和三个结果字段。用新 ID 发送 `payload_json: "{}"` 可验证 `failed`、`invalid_task_payload` 和无结果。用测试 provider 分别返回无效结构、报告不可用或一直等待，可复现 `invalid_output`、`provider_failed`、`task_deadline`。检查 `result` 为空，且 `last_error` 只有固定错误码。`next_retry_at` 为有限时间时会重投，为 `infinity` 时已停止重投。

## 排查与清理

- 握手失败时检查 Token、机器账号权限和 TCP 来源白名单。`4403` 表示权限撤销，`4409` 表示被另一个 Worker 替换。修复原因后重新启用 Worker。临时断线会退避重连。
- 心跳每 30 秒发送，事件租约由 Authority 管理。Worker 达到处理上限时让未领取的任务等待服务端重新投递。总时限覆盖 Agent Kit 排队，并预留最多 5 秒确认回传。
- 已生成的结果在进程内缓存 10 分钟，最多 128 条，收到重投并重新 ACK 后可回传同一个结果。进程重启后缓存会丢失，任务可能重新执行。数据库中的事件状态以 Authority 为准。
- 完成后停止 `ncgo-demo` Profile 和该测试工作区的 BFF、Authority 进程。在专用测试工作区执行 `docker compose -f compose.infra.yaml down -v` 清理测试数据，并撤销测试凭据。

本仓库的 `npm test -- tests/integration/ncgo-worker.test.ts` 使用真实本地 WebSocket 和替身 provider 检查协议。真实 BFF、Authority、PostgreSQL 和原生 provider 的结果以本节数据库查询为验收依据。

## 本次验证记录

2026-11-07 在临时工作区使用上述 ncgo 提交生成并构建了 BFF、Authority，启动独立的 PostgreSQL 16.9 和 Redis 7.4.3。

- 真实 dsh `0.2.1-rc.2` Profile 与同版本 Codex provider 完成合成任务。数据库同一个 `issue14-codex` 记录为 `completed`，`acked_at`、`completed_at` 有值，`result` 包含通过 Schema 校验的三个字段。
- 替身 provider 的成功、无效输出、不可用和超时均在真实数据库核对。前三种分别为 `completed`、不可重试 `failed`、不可重试 `failed`，超时为可重试 `failed`，错误只有固定代码。
- 在真实 Web 设置页修改 Worker 最大在途任务数并保存，Profile 文件保存了新值。Worker 停用时，卡片、凭据引用和检查结果仍然可见。Doctor 能发现同一静态清单。
- 根目录 304 项测试和 admin 160 项测试通过。新增协议测试使用替身 provider，覆盖重复事件、回执、重连、旧任务取消、排队时限、空闲心跳及鉴权/替换停止重连。
- Claude Code 原生调用在本机验证中超时，已正确回传 `task_deadline`。本次真实模型成功链路由 Codex 完成。
