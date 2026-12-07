# ncgo PR #91 冲突处理与 Codex 首版联调验收

[Agent Kit #14](https://github.com/byx-darwin/dsh-agent-kit/issues/14) 已明确首版真实 provider 使用 Codex。Claude Code 单列，其已验证边界为超时失败落库和可重试状态。11 月 7 日已有一次真实 Codex 结果落库，以及替身 provider、Kit 设置页和 464 项测试记录。以下要求针对合并候选重新验收。

上游 [PR #91](https://github.com/byx-darwin/ncgo-templates/pull/91) 仍打开，GitHub 标记不可直接合并。本方案以现场只读核验的 `main=4ebfb7f` 和功能分支 `f19e0e2` 为输入，共同祖先是 `858f20f`。三方预览有 **11 个文件、16 处文本冲突**。涉及默认配置、客户端和路由的组合改动，即使能自动合入也要一起复审。功能提交原有的 9 项 GitHub 检查通过只证明那个提交的检查结果。

## 处理顺序和冲突归属

正式处理时以更新后的 `main` 建隔离候选分支，按下表把事件功能接入。每一组先列出保留的契约，再运行对应测试。最终以生成产物而非模板差异本身验收。

| 顺序 | 文本冲突文件 | 保留与接入决定 |
| --- | --- | --- |
| 1. 配置与校验 | `admin-bff-hertz/hertz-template/conf_go.yaml`、`conf_test_go.yaml` | 保留 Rule Center 的独立默认地址、显式覆盖及密码修改限流校验和测试。追加 Agent 配置及启用时的 Token、机器账户 UID、CIDR 校验。两组测试都保留。旧配置无 Agent 段时继续工作。 |
| 2. BFF 启动与接路由 | `admin-bff-hertz/hertz-template/internal_base_server_server_go.yaml` | 在 `main` 的初始化上补 AgentEventService 的 Kitex 双向 gRPC、网关、bridge 及退出清理。现有 Admin 路由、独立 Rule Center 客户端和动态限流 resolver 保留。启用后增加机器鉴权的 `GET /api/v1/agent/stream` 和 `POST /internal/v1/agent-events`。关闭事件与告警时，验原有后台可以启动和使用。 |
| 3. 错误响应与已有业务 | `admin-bff-hertz/hertz-template/response_go.yaml`、`internal_handler_rate_limit_go.yaml`、`internal_handler_terminal_user_go.yaml` | 沿用 `main` 的 `rpcErrorRouter`，它已经处理原生 Kitex 业务码、HTTP 状态和公开消息。将 #91 的告警采集接到现有响应边界，保留现有错误响应形状。限流列表保留分页读全和独立规则服务，终端用户保留身份绑定、封禁、会话撤销、密码重置和审计分页。旧分支对 `response.Err` 的成片替换逐个核对，避免改变既有业务接口错误契约。 |
| 4. 模板版本 | `admin-bff-hertz/template.yaml`、`admin-services-kitex/template.yaml`、`micro-admin/template.yaml` | 以 `main` 版本 5、4、3 和当前字段类型为起点，按仓库发版规则决定递增值。保留主线新能力的描述，补上事件扩展说明，并核对模板组合能引用正确版本。 |
| 5. 文档和示例 | `admin-bff-hertz/README.md`、`micro-admin/README.md` | 保留现有应用登录、自助账号和后台管理说明，新增事件流、机器权限、部署升级和回收凭据的章节。Kit 的 ncgo 示例用已验通过的 Codex 路径做首选，Claude Code 说明注明单列。 |

上述 11 个文件之外，第二组还需复核下列跨文件组合。Authority 注册 `AgentEventService` 和双向流方法。BFF 从 `idl/z_agent_event.proto` 用 Kitex 直接生成双向客户端，保留 `f19e0e2` 避免遗漏流代码的修订。衔接 `make`、`prepare.sh`、`sqlc` 生成、PostgreSQL 迁移，以及 `agent:stream` / `agent:publish` 权限生成与种子。对既有环境检查升级脚本和权限补齐可重复执行。主线的 user-kitex 也有 000005 迁移编号，是否冲突取决于生成后的迁移路径和执行范围。先检查生成路径与各数据库的迁移账本，只有落到同一范围时才按该范围的规则调整编号。

Authority 目前按状态与时间领取，查询不按事件类型或消费者过滤。消费者 ID 带在租约上。首版用隔离的任务队列，并让 BFF、Authority 的告警开关保持关闭。共享队列或启用运维告警需要另测路由和租约占用；如需验 PR 的告警能力，在独立环境检查告警脱敏及错误状态保持。

## 真实联调验收

在合并候选的固定 ncgo CLI、模板、Kit 和 DSH/Codex 版本上，从干净目录生成并启动真实 BFF、Authority、PostgreSQL 和 Redis。首轮复跑可用历史已验证组合作基线，即 ncgo CLI `740a185`、DSH 与 Codex provider `0.2.1-rc.2`；最终以实际采用的版本为准。使用隔离数据库、专用机器账户、只读的 Codex 原生配置和合成业务输入。记录生成模板提交、安装构建记录和运行配置摘要。合并候选通过原有构建检查后，再进入端到端验收。

| 验收项 | 判通过的依据 |
| --- | --- |
| 干净生成和升级 | BFF 双向流 client、Authority 服务、SQLC 和路由均生成可编译。新库迁移成功，已有库能升级并保留资料。权限种子重复执行无重复授权。Agent 关闭时旧配置、正常登录、角色读权限、单独 Rule Center、限流跨页和终端用户会话操作通过。 |
| Codex 成功闭环 | 发布新的 `agent_task` 且要求回复。Worker 收到同 ID 并等 ACK 确认后才启动真实 Codex。BFF 收到结果，PostgreSQL 查到同一 `event_id` 的 ACK、完成时间、`status=completed`，结果与校验后的 `summary/evidence/needsHumanReview` 一致。 |
| 真实断线与结果确认丢失 | 分别覆盖结果持久化前断线重领、结果持久化后确认丢失两种情况。前者在租约允许时同 ID 再投，旧连接结果不会写到新会话。后者保留数据库已有完成结果，如果重投且缓存仍在，重放同一结果即可，不要求已完成任务强行重投。核对无并发重复执行和无重复业务结果。 |
| 失败、重试与容量 | 在真实 BFF/Authority/PostgreSQL 环境用可控替身制造无效结构、不可用、排队耗尽与超时。核对错误分类、结果为空、租约和重试时间。对可重试样本实际等到同 ID 再领并验证后续结果，保留失败及后续尝试证据。饱和时在途不越界，排队耗时计进任务时限，租约失效不能写成成功。 |
| 长连接、权限和替换 | 使用实际部署形态的 `wss://`。真实空闲超过 90 秒后仍能接任务。错误凭据或来源拒绝，撤销权限后在复验周期内关闭并报告 4403。再以同消费连接进行替换，旧 Worker 报告 4409 且停止争抢，新的连接仍可处理任务。 |
| 设置页与证据留存 | Agent Kit 页面实配 URL、凭据引用、provider、时限和在途上限并保存。停用时配置和检查仍可见。确认状态、表单读回及日志均无凭据原值。每例留 BFF 发布结果、Worker 同 ID 接收/ACK/调用/结果或失败、数据库状态查询。保留尝试序号或可区分尝试的时间戳以及最终结果校验，省略认证信息和原始输入。 |

上游已包含真实服务的 `TestAgentEndToEnd` 测试，需要启用其环境变量并使用运行中的工作区。可先借这个入口复跑服务端鉴权、租约、重投和替换，再用真实 Kit Worker 验相同故障路径。替身结果单报；Codex 走真实 provider。Claude Code 正向成功落库单列后续验收。ncgo 任务列表和历史 UI 不纳入这一版门槛。

本轮只更新 #14 的评估，完成只读冲突预览。未处理冲突，也未执行上述真实联调。
