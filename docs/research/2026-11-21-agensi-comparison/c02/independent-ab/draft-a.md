## Q1 环境和身份

选定运行的连接标记为真实的 dsh 0.2.1-rc.2，runner 走 native Profile，配置为 `claude-code`；业务 prompt 里的 HTTP 检查观察是合成输入。仅追踪来源说明选定运行中的脱敏事件 `TASK-C02` 和它的一条 PostgreSQL 投影。见 `inputs/run-output.txt` L1、`inputs/runner-excerpts.txt` L1–L4、L9–L15、`inputs/db-row.json` L1、`provenance.md` L5、L10。

## Q2 发布

选定 runner 调用 publish，向 `POST /internal/v1/agent-events` 提交 `event_type=agent_task`、`reply_required=true` 的 `TASK-C02`。BFF 将此路由交给 PublishHandler。脚本用 `curl -fsS` 丢弃返回体，未给出原始发布回执；数据库行表明选定事件已存在。见 `inputs/runner-excerpts.txt` L6–L15、`inputs/authority-excerpts.txt` L2 和 `inputs/db-row.json` L1。

## Q3 派发

运行摘录有 Profile 已连接标记；同一任务行的 `acked=true` 按查询表示 `acked_at IS NOT NULL`。源码描述 Authority 领取后发 `kind="event"`，ACK 帧调用 AckAgentEvent。已连接、该任务持久化 ACK 和协议预期属于不同证据，原始派发和 ACK 帧未提供。见 `inputs/run-output.txt` L1、`inputs/db-row.json` L1、`inputs/runner-excerpts.txt` L17–L22 和 `inputs/authority-excerpts.txt` L3–L8、L14–L16。

## Q4 超时

任务行的 `last_error` 投影为 `task_deadline`；Profile 配置预算为 `deadlineMs=120000`，工具记录整次命令耗时 `124.830819208` 秒并以 1 退出。Worker 可在预算耗尽时产生该错误，也可把 provider timeout 映射为同一错误；缺少触发分支、provider 内部原因及独立执行耗时的直接证据。见 `inputs/db-row.json` L1、`inputs/runner-excerpts.txt` L1–L4、L17–L22、`inputs/run-output.txt` L3–L5 和 `inputs/worker-excerpts.txt` L2–L6。

## Q5 失败回传

`TASK-C02` 的持久化读数为 `failed`、`acked=true`、`error=task_deadline`、`retries=1`、`willRetry=true`。协议将带事件 ID、retryable 和错误的 `kind="failed"` 路由到 FailAgentEvent，SQL 会写失败状态、错误、加一重试并安排退避。这些读数和两段实现互证本案的失败回写；原始发送帧和 `accepted` 回执均未提供。见 `inputs/db-row.json` L1、`inputs/runner-excerpts.txt` L17–L22、`inputs/authority-excerpts.txt` L4–L8、L18–L22 和 `inputs/worker-excerpts.txt` L2–L6。

## Q6 重试

`retry_count=1` 是此行保存的失败重试计数，`willRetry=true` 表示 `next_retry_at < infinity`，意味着已安排有限退避。处于 `failed` 的行须在 `next_retry_at <= now()` 时才满足再次领取时点约束。材料未提供具体退避时间、重试执行或重试成功读数。见 `inputs/db-row.json` L1、`inputs/runner-excerpts.txt` L17–L22、`inputs/authority-excerpts.txt` L10–L12、L18–L22。

## Q7 成功与完成

快照为 `status=failed`、`result=null`、`complete=false`，最后一项由 `completed_at IS NOT NULL` 投影。CompleteAgentEvent 另写 `completed`、`result` 及 `completed_at`，runner 也要求成功结构和结果；此快照只证实当时失败，业务成功、后续最终状态和 UI 均缺少实证。见 `inputs/db-row.json` L1、`inputs/runner-excerpts.txt` L17–L22、L36–L37 和 `inputs/authority-excerpts.txt` L24–L25。

## Q8 状态约束

领取包含 `pending`、租约过期的 `leased` 或 `acked`，以及到期的 `failed`，并要求 `next_retry_at <= now()`，领取写 `leased`、owner 和租约到期时间。ACK 检查事件 ID、租约 owner、当前状态与租约有效性，需回复时写 `acked` 并续租。失败要求同事件 ID、状态为 `leased` 或 `acked`、owner 匹配且 `lease_until > now()`，再清除 owner 和租约。以上是源码摘录中的约束，现场未提供抓包或每次租约读数。见 `inputs/authority-excerpts.txt` L10–L22。

## Q9 观察边界

runner 调用 `wait_row TASK-C02 completed 350`，循环遇见 `completed` 或 `failed` 时立即打印该行返回；未命中的轮次 sleep 0.35 秒，到循环上限时再查一行并返回 1。`350` 是最多轮询迭代数，材料只给整次命令 `124.830819208` 秒，缺少实际轮询时长或命中轮次。见 `inputs/runner-excerpts.txt` L13–L15、L24–L37 和 `inputs/run-output.txt` L3–L5。

## Q10 来源和脱敏

`provenance.md` L5 将运行和数据库行指向历史存档 L1678，L6 把基础脚本指向 L1394 并以 L1678 支持 Profile 变更，L7 指向固定 Authority commit，L8 指向 Worker 源文件 L150–L210。`SHA256SUMS` L1–L5 的指纹供复核五份分发文件；原始存档行哈希由来源清单声明。输出使用 `TASK-C02`，证据所需的源码路径、行号和公开协议字段以外未引用原始命令或认证参数。见 `provenance.md` L5–L10、`SHA256SUMS` L1–L5。
