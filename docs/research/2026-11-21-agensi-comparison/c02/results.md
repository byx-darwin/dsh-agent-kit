# C02 · ncgo Agent 任务 A/B 实测

同一任务 `TASK-C02` 由内部发布入口进入 ncgo，数据库读数留下持久 ACK 和 `failed / task_deadline`。失败已记录并设置有限的下一次重试时间。没有观察到再派发或成功结果，原始 WebSocket 帧与 Admin UI 回执未留存。失败回传由同 ID 落库读数与 Worker、Authority 实现互证。[脱敏案例](case.md) · [存档来源](provenance.md)

A 按日常方式操作。B 按清单批量抽取再回看原文。两次由同一个 Codex Agent 顺序执行，A 先做。操作者已参与成包，B 运行时也已熟悉 C02。四段均记录实际经过时间，包括 Agent 分析、工具等待和阶段内返工。没有真人计时样本。

| 阶段 | A 秒 | B 秒 | 观察到的节省 A − B（秒） |
| --- | ---: | ---: | ---: |
| 首次准备 | 5.857 | 12.911 | −7.054 |
| 证据整理 | 14.143 | 13.593 | +0.550 |
| 确定性检查 | 27.370 | 27.522 | −0.152 |
| 复核 | 28.625 | 11.010 | +17.615 |
| **合计** | **75.995** | **65.036** | **+10.959** |

B 含首次准备共少用 **10.959 秒（14.4%）**。证据整理加确定性检查合计只少用 0.398 秒，计入首次准备则多用 6.656 秒。复核少用 17.615 秒，是总差值的主要来源。单个 Agent 顺序跑同一案例，无法区分清单、运行顺序和材料熟悉度各自造成的差值。

共同输入是五份尚未汇成证据索引的脱敏摘录。选定来源以后，成包与核对经过 81.633 秒，两路共用且单列。前期查找原始记录、最终写档及写档后校验未进入两路计时。B 为本例适配具体命令的成本计入 B 首次准备。

## 漏项核对

两路按事先列好的 [十项验收](protocol.md) 自查，最终均覆盖 **10/10**，没有发现未补齐的验收项。A 复核收紧了原生 provider 的表述。B 批量检索漏掉 ACK 分支原文和续租条件，已在核对阶段回看原文补上。两路都保留发布原始回执、WebSocket 原始帧、实际重投、最终业务结果和 Admin UI 状态的证据缺口。

## A 路径记录

**首次准备。** 阅读案例和共同验收要求，确认五份输入，选用常用的原文阅读、Python JSON 读取和 shasum。

**证据整理**

| 片段 | 类型 | 整理结果 |
| --- | --- | --- |
| run-output 1、3–5 | 实际控制台和执行元数据 | Profile 已连接，联调命令退出码 1，整次用时 124.830819208 秒。 |
| runner 1–15 | 启动配置和发布脚本 | 原生 Claude Code 配置，Worker 预算 120,000 ms。发布入口、事件类别、回传要求和 TASK-C02 的调用见此处。 |
| db-row 1、runner 17–22 | 事件行的 PostgreSQL 查询投影 | 同 ID 已 ACK，错误为 task_deadline。查询还提供结果、完成映射和重试时间是否有限。 |
| runner 24–37 | 等待脚本 | 等待成功时也会在读到 failed 后返回，成功断言另行检查。 |
| authority 2–25 | 固定版本的路由、协议和 SQL | 发布、领取、ACK、失败和成功结果是不同动作。 |
| worker 2–6 | Worker 源码摘要 | ACK 后处理，超时可以从几个条件产生，回传用同一事件 ID。 |
| provenance、SHA256SUMS | 来源与完整性 | 只选一轮联调的事件行，原始标识统一替换。 |

顺序能关联为发布、领取及 ACK、失败状态及下一重试资格。逐帧和逐阶段绝对时间戳未留存，数据库快照不提供后续轨迹。

**确定性检查**

| 项目 | 核对结果 | 依据 |
| --- | --- | --- |
| Q1 | 五份输入只追踪 `TASK-C02` 所在的一次运行。实际 ncgo、DSH、PostgreSQL 在隔离环境联调，运行使用原生 Claude Code 配置和合成业务输入。 | case、runner 1–15、provenance |
| Q2 | 脚本向 BFF `POST /internal/v1/agent-events` 提交 `agent_task`，设 `reply_required=true`。原始发布回执被丢弃，后续同 ID 行佐证已入系统。 | runner 6–22、db-row 1 |
| Q3 | Profile 已连接是会话级证据；同 ID `acked=true` 是该事件已获持久 ACK 的证据，结合派发协议支持已派发。缺少该任务的原始 WebSocket 派发帧。 | run-output 1、db-row 1、authority 3–5、14–16 |
| Q4 | 记录错误 `task_deadline`。120,000 ms 是 Worker 的配置预算，124.830819208 秒是整个命令时长。无法从错误归一化代码定位 provider 内部卡点或证明是哪一个超时分支。 | runner 1–4、run-output 3–5、db-row 1、worker 2–5 |
| Q5 | 同 ID 行已持久化 `status=failed`、`last_error=task_deadline`（投影为 `error`）。与 Worker 的失败回传及 Authority 失败转换一致。未留原始 `failed` 帧或 `accepted` 回执。 | db-row 1、runner 17–22、authority 7–8、18–22、worker 3–6 |
| Q6 | `retries=1` 是失败转换把计数加一。`willRetry=true` 是有限的 `next_retry_at`，到期后可再次领取。没有实际重投、第二次 ACK 或重试成功证据。 | db-row 1、runner 17–22、authority 10–12、18–22 |
| Q7 | 记录中 `result=null`、`complete=false`，该快照没有成功业务结果或完成时间。无法判断观察截止之后的最终状态，也没有 Admin 界面展示证据。 | db-row 1、authority 24–25 |
| Q8 | 领取进入 leased。失败时须同 ID、匹配租约归属、未过期且状态为 leased 或 acked，转换后释放租约。静态约束解释落库状态，原始帧和该次租约精确时间未知。 | authority 10–22、provenance |
| Q9 | `350` 是最多循环次数，每次等待 0.35 秒另加查库开销。等 completed 时看到 failed 可提前返回，成功还有单独断言。单个快照和整次退出码 1 未覆盖下一次重投。 | runner 13–15、24–37、run-output 3–5 |
| Q10 | 五份 SHA-256 均匹配，索引区分原始输出、脚本和代码摘录。用同一别名关联数据，原始身份、地址和凭据未保留在输出。 | SHA256SUMS、provenance、inputs |

**复核。** 回看数据库投影、轮询停止条件、代码约束及指纹。别名与发布脚本一致，五份输入均未变化。将初稿的“Claude Code 在联调中执行”收紧为“运行使用原生 Claude Code 配置”，单任务的 provider 调用细节仍缺少直接日志。另核实 `retries=1` 是失败计数，`350` 是轮询上限，均保留原语义。复核后未见缺项，措辞修改计入复核。

## B 路径记录

**首次准备。** 阅读共用验收和 B 清单，核对工具、输入目录及 jq 版本，按 C02 的 DB 字段与文本调整抽取命令。命令适配计入本段。

**证据整理**

| 证据来源 | 抽取结果和原文位置 |
| --- | --- |
| 实际运行 | run-output 1、4–5 提供 Profile 连接、退出码 1、整次命令用时 124.830819208 秒。 |
| 启动和发布 | runner 2–4、8–15 提供原生 provider、120,000 ms 配置和 `TASK-C02` 的发布方式。 |
| 业务事件行 | db-row 1 输出 ID、ACK、失败、失败计数、可重试、无结果和未完成。runner 17–22 列明字段来源。 |
| 观察范围 | runner 24–37 提供提前退出条件、轮询间隔和成功断言。 |
| 状态协议 | authority 2–25 提供 BFF 路由、派发和回传转换，worker 2–6 对应 ACK、错误及结果路径。 |
| 完整性 | provenance 对应原始记录及固定代码来源，SHA256SUMS 锁定五个片段。 |

由控制台和数据行建立观察顺序，静态代码只用于解释状态。摘录限一次运行，无逐帧或精确分段时间。

**确定性检查**

| 项目 | 核对结果 | 依据 |
| --- | --- | --- |
| Q1 | `TASK-C02` 来自一次独立的实际联调记录。ncgo、PostgreSQL 和 DSH Profile 实际运行，配置为原生 Claude Code，任务内容是合成 HTTP 观测。 | case、provenance、runner 1–14、run-output 1 |
| Q2 | 发布通过 BFF `POST /internal/v1/agent-events`。请求为 `agent_task`，`reply_required=true`。脚本丢弃响应体，同 ID 数据行是入系统的后续佐证。 | runner 6–22、authority 2、db-row 1 |
| Q3 | 连接标记只说明会话建立，所选事件的 `acked=true` 表示 ACK 已持久化，配合 claim/send 协议支持已派发。没有该 ID 的原始 event 帧。 | run-output 1、db-row 1、authority 3–5、14–16 |
| Q4 | 错误投影为 `task_deadline`。120,000 ms 是配置预算，124.830819208 秒属于整个运行命令。Worker 将多种超时条件映射到同一错误，单次 provider 内部原因和精确耗时未知。 | run-output 3–5、runner 1–4、db-row 1、worker 2–5 |
| Q5 | 同 ID 的 `failed` 和 `task_deadline` 由 PostgreSQL 直接读得，和 `failed` 帧携带错误交给 Authority 落库的实现对应。原始失败帧和 `accepted` 回执均缺失。 | db-row 1、runner 17–22、authority 7–8、18–22、worker 3–6 |
| Q6 | `failCount=1` 对应失败转换计数加一，`retryTimeFinite=true` 对应有限的 `next_retry_at`。到期具备再领取条件，实际重投、第二次 ACK 或重试成功均未观测。 | db-row 1、runner 17–22、authority 10–12、18–22 |
| Q7 | `resultPresent=false` 来自 `result=null`，`completed=false` 来自无完成时间。只证实观察点没有成功结果，最终状态以及后台界面是否展示未知。 | db-row 1、runner 17–22、authority 24–25 |
| Q8 | 满足时间条件后 claim 会写租约，ACK 将事件置为 acked 并续租。失败写入要求同 ID、同租约持有者、未过期且处于 leased 或 acked，完成失败转换后释放租约。这些是源码行为，现场租约时间与原始帧未知。 | authority 10–22、provenance |
| Q9 | `350` 是最大循环次数，轮询睡眠间隔为 0.35 秒。等 completed 时读到 failed 也可退出，后续有单独的成功断言。当前观测无法说明后续重投，也未记录实际轮询次数。 | runner 15、24–37、run-output 3–5 |
| Q10 | 五条 SHA-256 核对通过。来源说明区分存档摘录、脚本和代码片段，逐一用脱敏别名或文件位置引用。 | SHA256SUMS、provenance、inputs |

**复核。** 复核断言同一事件 ID、持久 ACK、明确的 null 结果和未完成标记，重查重试投影及五个输入的哈希。检索阶段的正则没有抓到 ACK 分支行和续租说明，检查阶段已回看上下文补齐。最终十项均有证据，未把配置或源码当作原始帧，也未把有限重试时间当成重试已执行。

## B 路径执行的提取命令

这些命令读本地静态副本。在 C02 目录运行。

```sh
jq -ce '{eventId:.id,status,acknowledged:.acked,error,failCount:.retries,retryTimeFinite:.willRetry,resultPresent:(.result!=null),completed:.complete}' inputs/db-row.json
rg -n 'Profile connected|exit_code|command_duration|provider:|deadlineMs:|POST|event_type=|discarded the response|wait_row TASK|next_retry_at|retry_count|lease_until|claim|acked_at|FailAgentEvent|CompleteAgentEvent|kind="accepted"|status=="failed"|sleep 0.35|Expected status|task_deadline' inputs -g '*.txt'
jq -e '{ackRecorded:(.acked==true),failureRecorded:(.status=="failed" and (.error|type=="string")),failureCount:.retries,retryTimeFinite:(.willRetry==true),completedRecorded:(.complete==true),resultRecorded:(.result!=null)}' inputs/db-row.json
shasum -a 256 -c SHA256SUMS
```
