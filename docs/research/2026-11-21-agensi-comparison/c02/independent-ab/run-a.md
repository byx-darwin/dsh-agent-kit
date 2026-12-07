# C02 离线联调证据核对

## 首次准备

本轮以目录内的 task.md、method.md、provenance.md、SHA256SUMS 和 inputs/ 五份摘录为材料。用 rg --files 枚举文件，用带行号的读取记录证据位置，再用 shasum -a 256 -c 复核指纹。按准备、整理、逐项检查、复核顺序处理。

## 证据索引与顺序

| 材料 | 可用证据 |
| --- | --- |
| `inputs/run-output.txt` L1, L3–L5 | 原始运行摘录的连接标记、工具退出码和整段命令用时。 |
| `inputs/db-row.json` L1 | 按选定事件投影的 PostgreSQL 持久化读数。 |
| `inputs/runner-excerpts.txt` L1–L4、L6–L15、L17–L37 | Profile 设置、入口与请求语义、按事件投影的查询、轮询停止条件和成功断言。 |
| `inputs/authority-excerpts.txt` L1–L25 | 固定版本的 BFF、Authority 帧处理和 SQL 转换说明。 |
| `inputs/worker-excerpts.txt` L1–L6 | Worker 的 ACK、provider 和响应路径说明。 |
| `provenance.md` L3–L10、`SHA256SUMS` L1–L5 | 运行存档行及指纹、脚本和源码出处、选样与脱敏范围、五个分发输入的校验清单。 |

逻辑顺序为真实 Profile 已连接，runner 向内部入口提交选定事件并按事件 ID 开始轮询。协议模型中领取和派发先于 ACK 及 provider 路径。该事件被观察到的数据库快照同时为已 ACK 和失败，随后留存的命令元数据为退出码 1。材料未提供逐事件时间戳，此顺序以脚本调用、协议和最终留存记录为依据。见 `inputs/run-output.txt` L1–L5、`inputs/runner-excerpts.txt` L6–L34、`inputs/authority-excerpts.txt` L2–L8、`inputs/worker-excerpts.txt` L2–L6 和 `inputs/db-row.json` L1。

材料缺少原始发布 HTTP 回执和完整派发、ACK、失败、accepted 帧，未提供 provider 日志及内部超时根因、任务精确开始和结束时刻、有限退避的精确时间、后续领取或成功结果、最终稳定状态或 UI 观察。原始存档行和完整源文件也未随包提供，分发文件指纹可以本地复算，历史原始行指纹只能从来源清单读取。

## Q1 环境和身份

2026-11-07（北京时间）的选定本地联调包含真实 dsh 0.2.1-rc.2 的连接标记、native Profile 和对应的 PostgreSQL 持久化读数。Profile 配置为 `claude-code`，业务 prompt 中的 HTTP 检查观察为合成输入。范围仅含选定运行的脱敏事件 `TASK-C02` 和该事件的一条 PostgreSQL 投影。来源清单排除了另一次同名事件、合成 provider 测试和成功的 Codex 任务。见 `inputs/run-output.txt` L1、`inputs/runner-excerpts.txt` L1–L4、L9–L15、`inputs/db-row.json` L1、`provenance.md` L5、L10。

## Q2 发布

选定 runner 调用 publish，向 `POST /internal/v1/agent-events` 提交 `event_type=agent_task`、`reply_required=true` 的 `TASK-C02`。BFF 将此路由交给 PublishHandler。脚本用 `curl -fsS` 并丢弃响应体，材料未保留原始发布回执、HTTP 状态或响应头。数据库行提供选定事件确已持久化的下游证据。见 `inputs/runner-excerpts.txt` L6–L15、`inputs/authority-excerpts.txt` L2 和 `inputs/db-row.json` L1。

## Q3 派发

运行摘录有 Profile 已连接标记；同一任务行的 `acked=true` 按查询表示 `acked_at IS NOT NULL`。源码描述 Authority 领取后发 `kind="event"`，ACK 帧调用 AckAgentEvent。Worker 源码描述发送 ACK 后等 `accepted` 再进入 provider 路径。留存材料只有连接标记和该事件的持久化 ACK，原始派发帧、ACK 帧和 ACK 回执均未提供。见 `inputs/run-output.txt` L1、`inputs/db-row.json` L1、`inputs/runner-excerpts.txt` L17–L22、`inputs/authority-excerpts.txt` L3–L8、L14–L16 和 `inputs/worker-excerpts.txt` L2。

## Q4 超时

任务行的 `last_error` 投影为 `task_deadline`；Profile 配置预算为 `deadlineMs=120000`（120 秒）。工具记录整次命令耗时 `124.830819208` 秒并以 1 退出。Worker 可在预算耗尽时产生该错误，也可把 provider timeout 映射为同一错误；缺少触发分支、provider 内部原因及独立执行耗时的直接证据。见 `inputs/db-row.json` L1、`inputs/runner-excerpts.txt` L1–L4、L17–L22、`inputs/run-output.txt` L3–L5 和 `inputs/worker-excerpts.txt` L2–L6。

## Q5 失败回传

`TASK-C02` 的持久化读数为 `failed`、`acked=true`、`error=task_deadline`、`retries=1`、`willRetry=true`。协议将带事件 ID、retryable 和错误的 `kind="failed"` 路由到 FailAgentEvent，SQL 会写失败状态、错误、加一重试并安排退避。数据库快照直接支持失败已持久化，协议和 SQL 摘录支持该状态与失败回传路径一致。按协议，成功转换会生成同事件的 `accepted`，Worker 会等待回执。材料未提供原始失败帧或 `accepted` 回执，Worker 实际收取回执未获直接验证。见 `inputs/db-row.json` L1、`inputs/runner-excerpts.txt` L17–L22、`inputs/authority-excerpts.txt` L4–L8、L18–L22 和 `inputs/worker-excerpts.txt` L2–L6。

## Q6 重试

失败转换递增 `retry_count`，此行保存的值为 1。`willRetry=true` 只表明 `next_retry_at < infinity`，与已安排有限退避一致。处于 `failed` 的行须在 `next_retry_at <= now()` 时才满足再次领取时点约束。材料未提供具体退避时间、重试执行或重试成功读数。见 `inputs/db-row.json` L1、`inputs/runner-excerpts.txt` L17–L22、`inputs/authority-excerpts.txt` L10–L12、L18–L22。

## Q7 成功与完成

快照为 `status=failed`、`result=null`、`complete=false`，最后一项由 `completed_at IS NOT NULL` 投影。CompleteAgentEvent 另写 `completed`、`result` 及 `completed_at`，runner 也要求完成状态、ACK、完成时间戳和符合分析 schema 的输出。该次快照记录失败且未保存完成时间或结果，业务成功未获证实。后续最终状态和 UI 表现均未观察。见 `inputs/db-row.json` L1、`inputs/runner-excerpts.txt` L17–L22、L36–L37 和 `inputs/authority-excerpts.txt` L24–L25。

## Q8 状态约束

领取包含 `pending`、租约过期的 `leased` 或 `acked`，以及到期的 `failed`，并要求 `next_retry_at <= now()`，领取写 `leased`、owner 和租约到期时间。ACK 检查事件 ID、租约 owner、当前状态与租约有效性，用 `COALESCE(acked_at, now())` 保留已有 ACK 时间，需回复时写 `acked` 并续租。失败要求同事件 ID、状态为 `leased` 或 `acked`、owner 匹配且 `lease_until > now()`，再清除 owner 和租约。以上是源码摘录中的约束，现场未提供抓包或每次租约读数。见 `inputs/authority-excerpts.txt` L10–L22。

## Q9 观察边界

runner 调用 `wait_row TASK-C02 completed 350`，循环遇见 `completed` 或 `failed` 时立即打印该行返回；未命中的轮次 sleep 0.35 秒，到循环上限时再查一行并返回 1。`350` 是轮询迭代上限。观测到 `failed` 即可结束等待，即使后续成功断言要求 `completed`。只有整次命令 `124.830819208` 秒的读数，材料未标示失败行来自提前命中还是循环结束后的查询，实际轮询时长和迭代数无法确定。见 `inputs/runner-excerpts.txt` L13–L15、L24–L37 和 `inputs/run-output.txt` L3–L5。

## Q10 来源和脱敏

`provenance.md` L5 将运行和数据库行指向历史存档 L1678，L6 把基础脚本指向 L1394 并以 L1678 支持 Profile 变更，L7 指向固定 Authority commit，L8 指向 Worker 源文件 L150–L210。执行 `shasum -a 256 -c SHA256SUMS`，五份分发文件全部通过。原始存档行的两项 SHA-256 见来源清单，材料未包含原始行，无法独立复算。报告和初稿使用脱敏事件标识 `TASK-C02`，未包含原始事件 ID、认证信息、连接地址或业务提示正文。见 `provenance.md` L5–L10、`SHA256SUMS` L1–L5。

## 复核与补漏

- 补充 Q1 的日期、真实 PostgreSQL 证据和排除范围，明确本轮只追踪选定的历史运行。
- 补充 Q2 和 Q3 的原始回执缺口，将发布响应、连接标记、任务持久化 ACK 和 ACK 回执分别核对。
- 补充 Q4 的预算单位，收紧 Q5 对失败回写与 Worker 实际收取回执的表述，并按 Q6 和 Q7 分别核对退避安排、执行证据、结果为空和未完成。
- 补充 Q8 的 ACK 时间保留逻辑。Q9 补明两条可能的轮询输出路径。材料中的失败行与提前返回和循环尾查询均相容，退出码 1 无法单独确定走了哪条路径。
- Q10 复算并核对五份摘录的 SHA-256，全部与清单相符。逐一比对报告及初稿中的标识，任务标识只有脱敏值 `TASK-C02`。复核未发现原始请求、认证参数、连接地址或提示原文。
- 复核后仍缺少原始发布响应、派发及回传帧和回执、provider 的内部根因与耗时、实际轮询跨度、后续重试及最终状态、UI 证据和供复算的历史存档原始行。
