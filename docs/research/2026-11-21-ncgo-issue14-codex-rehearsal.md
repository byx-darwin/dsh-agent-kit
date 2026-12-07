# ncgo #14 Codex 联调准备单

[上游 #91](https://github.com/byx-darwin/ncgo-templates/pull/91) 当前未合并。[Agent Kit #14](https://github.com/byx-darwin/dsh-agent-kit/issues/14) 可以先固定工具链、隔离环境、测试输入和留证格式，并用固定功能提交做演练。正式验收在 #91 合入后锁定含该功能的上游提交，再从干净环境复跑。首版真实 provider 用 Codex，Claude Code 单列。

## 版本

| 组件 | 11 月 7 日成功联调的基线 |
| --- | --- |
| ncgo 模板 | `f19e0e201e46808ed7faa1ac9e55dfb78b86c932`，由该提交直接生成 `admin-services-kitex` 和 `admin-bff-hertz` |
| ncgo CLI | 源码提交 `740a185`，内置 assets `0.1.34`。生成服务时显式选用上述模板目录 |
| Agent Kit | Git 基线 `e2afbd1` 加本地 ncgo 改动。Kit、Admin 本地 tarball 均为 `0.3.0`，Worker 示例为 `0.1.0` |
| DSH 和 provider | `@deepseek-ai/dsh@0.2.1-rc.2`、`@deepseek-ai/dsh-subagent-codex@0.2.1-rc.2` |
| DSH 配套包 | `@deepseek-ai/cordis@4.0.5`、`@deepseek-ai/schemastery@3.18.5`、`@deepseek-ai/dsh-typert-protocol@0.2.1-rc.2` |
| 数据库和缓存 | PostgreSQL `16.9`、Redis `7.4.3` |
| 历史工具链 | Go `1.26.6`、Node.js `26.7.0`。执行时另记 npm、Docker Compose、hz、kitex、sqlc、goose 和可取得的原生 Codex 版本及模型配置 |

Kit 本地改动尚未提交，单独写 `e2afbd1` 或 `0.3.0` 不足以还原它。准备演练时，保留一份包含本地改动及未跟踪 Worker 示例的独立源码快照，记录三个 tarball 的文件名和 SHA-256，再用 DSH Profile 的实际解析版本对账。DSH 五个固定版本已核对存在公开 npm 元数据和 tarball 地址。本轮未下载或安装。

## 可提前准备的环境

- **服务和数据。** 准备独立生成目录、Compose 项目、数据库和端口。Authority、Admin BFF、PostgreSQL、Redis 都用真实服务。固定模板自带 compose 默认 PostgreSQL 15 和 Redis 7 通用镜像，若目标是复现上次的 16.9 / 7.4.3，先在隔离环境指定对应镜像，并在证据中记录实际版本。核对 BFF 和 Authority 均关闭 `alerts_enabled`，队列仅放本次任务。
- **连接和权限。** 演练允许 loopback `ws://`，远程及正式长连接验收使用 `wss://`。BFF 用专用机器账户及 `agent:stream`、`agent:publish` 权限，CIDR 按 BFF 实际看到的 TCP 来源填写。BFF 通过 `AGENT_TOKEN` 读取测试凭据，Worker 用 `NCGO_AGENT_TOKEN` 引用同一测试值。
- **Profile 和只读边界。** 单独使用 `ncgo-demo` DSH Profile、空任务目录和隔离的 Codex 原生配置及鉴权。Codex 原生配置使用 `sandbox_mode = "read-only"`。Provider 的 `permissionMode: never` 控制是否询问审批。Kit 额外声明 `declaredPermissions.codex: read-only`，实际限制仍由原生 Codex 控制。先用合成输入做一次最小调用，留成功状态和耗时。
- **演练输入。** 先用一条正常任务，推荐总时限 120 秒、Kit 并发 1、Worker 在途上限 2。后续场景另建 ID。按 `环境代次 + event_id` 记账，以免把不同数据库中的同名事件拼在一起。

## 操作步骤

1. **生成并启动。** 从干净 micro workspace 出发，用 `ncgo add rpc authority --template-dir ...` 和 `ncgo add bff admin --template-dir ...` 显式引用固定模板。按 Quick Start 放入 compose、Makefile 和 scripts，启动基础服务，跑 `make prepare`、迁移和权限种子，再分别构建并启动 Authority、BFF。留生成和迁移记录。[固定提交的 Quick Start](https://github.com/byx-darwin/ncgo-templates/blob/f19e0e201e46808ed7faa1ac9e55dfb78b86c932/micro-admin/README.md#quick-start)
2. **启用 BFF 的 Agent 入口。** 在生成的开发配置启用 `agent.enabled`，配置机器账户、CIDR、该实例的 consumer ID 和测试凭据。实时事件连接走 `GET /api/v1/agent/stream`，发布任务走 `POST /internal/v1/agent-events`。BFF 与 Authority 的告警保持关闭。
3. **装载 Worker。** 在独立源码目录按 README 生成 Kit、Admin、Worker 三份本地 tarball。把三包、固定 Codex provider 和配套包加载到测试 Profile。启用 `agent-kit-ws`、`agent-kit-agent-tasks`、`subagent-codex` 和 `ncgo-agent-worker`。Worker 的 `provider` 用 `codex`，`tokenRef` 用 `NCGO_AGENT_TOKEN`，`deadlineMs` 用 `120000`，`maxInFlight` 用 `2`。先跑 Doctor 或看 Agent Kit 设置页，再启动 Worker，保留 Authority 响应后的连接健康记录。
4. **发一条全新任务。** 用新 `event_id` 发送 `event_type=agent_task`、`reply_required=true`，`payload_json` 是含 `task` 字符串的 JSON。只放合成数据。保留发布时间、HTTP 状态和脱敏发布回执。只有重试同一个发布请求时才复用 ID。
5. **用同一个 ID 查 Worker 和 PostgreSQL。** Worker 到 `agentTasks` 时，把 `event_id` 的 SHA-256 前 16 个十六进制字符传入 `traceId`。用这个值在包含 info 日志的实际输出里定位 `agent task started/finished/failed`，记录 provider、时间、`taskId` 和错误码。映射可用 `printf '%s' "$NCGO_DRILL_EVENT_ID" | shasum -a 256 | cut -c 1-16`。Worker 日志可能没有原始 ACK 或 result 帧，单独保留其缺口，数据库的已持久化时间和状态用来确认对应阶段。
6. **判定并回收演练环境。** 同一事件已 ACK、有完成时间、`status=completed`，且 `result` 与通过 Worker Schema 校验的 `summary`、`evidence`、`needsHumanReview` 一致，才记为成功。失败时保留 `last_error`、失败计数和下一可重试时间，若要确认恢复则等到实际再领和后续结果。先保存脱敏证据，再停止独立 Profile、BFF、Authority 和专用基础服务，撤销测试凭据。

Worker 安装、发布和 PostgreSQL 查询命令采用[现有示例](/Users/xs/Documents/workspce/github.com/byx-darwin/dsh-agent-kit/examples/ncgo-agent-worker/README.md:23)，以该文档的 Codex 说明替换默认 Claude Code provider。

## 一单留证清单

| 留证点 | 最小内容 |
| --- | --- |
| 运行标识与版本 | 环境代次、`event_id`、Worker `traceId`、开始结束时间和时区。记录模板及 CLI 提交、Kit 源码快照和 tarball 指纹、Profile 实际包版本、Go/Node、PostgreSQL/Redis。 |
| 环境和配置 | Authority、BFF 启动与迁移摘要，机器权限检查，Agent Kit 设置页保存结果，Codex 原生只读配置摘要。凭据只保留引用名。 |
| Admin BFF | HTTP 发布时间、状态和脱敏回执，明确是否收到发布成功。有请求 ID 或原始协议时点时一并记录。 |
| Worker | 同 `traceId` 的执行开始、结束或失败，`taskId`、provider、耗时及固定错误码。若能观察 ACK 和回传确认，保留相应时间；不可观察时标注缺口。 |
| PostgreSQL | 同 ID 保存 `created_at`、`acked_at`、`completed_at`、`status`、`result` 或 Schema 核对结果，以及需要时的 `lease_owner`、`lease_until`、`retry_count`、`next_retry_at`、`last_error`。结论注明成功、失败待重试、实际恢复或证据不足。 |

数据库查询在固定模板表名与字段下可按以下投影执行，`event_id` 由 `psql -v event_id=...` 传入。只连接该次演练的数据库：

```sql
SELECT event_id, event_type, reply_required, status, created_at, acked_at,
       updated_at, completed_at, retry_count, next_retry_at,
       lease_owner, lease_until, last_error, result
FROM agent_events
WHERE event_id = :'event_id';
```

合入 #91 后，更新模板提交和实际工具链，对固定版本重跑上述成功闭环，再执行断线与丢回执、实际重试、容量、真实 `wss://` 长空闲、撤权和替换。结果按同一候选版本写回 #14。替身故障记录与真实 Codex 成功证据分别标注。[上游冲突与正式验收清单](/Users/xs/Documents/workspce/github.com/byx-darwin/dsh-agent-kit/docs/research/2026-11-21-ncgo-pr91-resolution-assessment.md)

本次只整理准备单，未运行联调。
