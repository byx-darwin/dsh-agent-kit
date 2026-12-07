# C02 离线联调证据核对

## 1. 首次准备

确认本轮输入为 `inputs/run-output.txt`、`inputs/runner-excerpts.txt`、`inputs/authority-excerpts.txt`、`inputs/worker-excerpts.txt`、`inputs/db-row.json`，溯源及校验文件为 `provenance.md` 与 `SHA256SUMS`。路线 B 依序用 `jq` 读取 JSON 数据库摘要、用 `rg -n` 批量定位运行和源码锚点、用 `shasum -a 256 -c SHA256SUMS` 校验输入。用 `nl -ba` 回看完整摘录和补齐行号。准备阶段只核对目录和工具可用性。

## 2. 证据索引与顺序

| 材料 | 证据类型和定位 |
| --- | --- |
| `inputs/run-output.txt` 第 1、3–5 行 | 选定命令的真实 Profile 连接标记、退出码及整次命令用时。 |
| `inputs/db-row.json` 第 1 行 | 按事件 ID 查询所得的 PostgreSQL 持久化行投影。 |
| `inputs/runner-excerpts.txt` 第 1–15、17–22、24–37 行 | Profile 配置、发布和输入语义、SQL 查询投影、轮询及后置断言。 |
| `inputs/authority-excerpts.txt` 第 2–8、10–25 行 | BFF 路由、Authority 协议处理及领取、ACK、失败与完成转换。 |
| `inputs/worker-excerpts.txt` 第 2–6 行 | Worker 的 ACK 等待、超时映射、响应和回执路径。 |
| `provenance.md` 第 5–10 行；`SHA256SUMS` 第 1–5 行 | 上游出处、选定运行范围、脱敏和交付摘录的清单。五份输入 SHA-256 校验通过。 |

保留的脚本显示真实 Profile 路径调用发布，随后按同一事件 ID 轮询；脚本的协议因果链为领取与派发、ACK、处理结果或失败、Authority 转换。实际材料保留一条 Profile 连接标记和一条同时含已存 ACK、失败、有限重试时间标记的数据库行；整次命令退出码为 1。材料没有提供每个里程碑的独立时钟时间。依据为 `inputs/runner-excerpts.txt` 第 8–15、24–37 行、`inputs/authority-excerpts.txt` 第 3–8、10–25 行、`inputs/db-row.json` 第 1 行以及 `inputs/run-output.txt` 第 1、3–5 行。

缺项包括原始发布状态或回执体，原始派发、ACK、失败或 accepted 帧及对应时刻，provider 内部日志和实际起止时刻，重试绝对时间、执行或成功记录，后续最终状态和 UI 证据，以及每轮轮询的时间、次数或具体退出分支记录。原始存档行也未随摘录交付。

## 3. 确定性检查结果

**Q1 环境和身份**  
本案使用真实连接的 dsh 0.2.1-rc.2 原生 Profile 和 PostgreSQL 持久化数据，Profile 配置为 `claude-code`。业务提示输入则是合成 HTTP 检查观察。只追踪选定一次运行的脱敏事件 `TASK-C02`。依据为 `inputs/run-output.txt` 第 1 行、`inputs/runner-excerpts.txt` 第 1–4、11、14–22 行、`inputs/db-row.json` 第 1 行及 `provenance.md` 第 10 行。

**Q2 发布**  
所保留的调用路径使用 `POST /internal/v1/agent-events`，请求的 `event_type=agent_task`、`reply_required=true`。Authority 源码将该入口映射到 `PublishHandler`。脚本用 `curl -fsS` 并丢弃响应体，材料未保留原始 HTTP 状态、回执体。依据为 `inputs/runner-excerpts.txt` 第 6–10、13–15 行及 `inputs/authority-excerpts.txt` 第 2 行。

**Q3 派发**  
运行输出证实 Profile 已连接。相同事件 ID 行的 `acked=true` 表示该任务的 `acked_at` 已持久化。源码显示 Authority 领取后发送 `kind="event"`，收到任务 ACK 后更新记录。Worker 代码等待 ACK 回执后才进入 provider 路径。摘录未提供本任务的原始派发帧、ACK 帧或 ACK 回执。依据为 `inputs/run-output.txt` 第 1 行、`inputs/db-row.json` 第 1 行、`inputs/runner-excerpts.txt` 第 17–22 行及 `inputs/authority-excerpts.txt` 第 3–5、8、14–16 行及 `inputs/worker-excerpts.txt` 第 2 行。

**Q4 超时**  
数据库读数中的实际错误码为 `task_deadline`。Profile 的任务配置预算为 `deadlineMs=120000`，而工具记录的是整次命令用时 `124.830819208` 秒及退出码 `1`。Worker 源码可以在任务剩余预算耗尽时产生该错误，也可把 provider 超时映射为相同错误。选定运行的具体触发分支、provider 内部根因和独立用时未知。依据为 `inputs/db-row.json` 第 1 行、`inputs/runner-excerpts.txt` 第 1–4 行、`inputs/run-output.txt` 第 3–5 行及 `inputs/worker-excerpts.txt` 第 2–5 行。

**Q5 失败回传**  
`TASK-C02` 的持久化行显示 `status=failed`、`error=task_deadline`、`acked=true`、`retries=1`、`willRetry=true`，查询按相同事件 ID 将 `last_error` 投影为 `error`。SQL 同时将 `retry_count` 作为 `retries`，用 `next_retry_at < 'infinity'::timestamptz` 生成 `willRetry`。Worker 可携带该事件 ID 和错误发送失败响应并等待回执。Authority 将 `kind="failed"` 交给 `FailAgentEvent`，按事件 ID、状态和有效租约更新失败、错误及重试属性，成功转换会返回同一事件 ID 的 `kind="accepted"`。该事件的失败落库有数据库实测证据，协议和 SQL 提供间接互证，缺少原始失败帧及 accepted 回执。依据为 `inputs/db-row.json` 第 1 行、`inputs/runner-excerpts.txt` 第 17–22 行、`inputs/worker-excerpts.txt` 第 2–6 行及 `inputs/authority-excerpts.txt` 第 7–8、18–22 行。

**Q6 重试**  
`retries=1` 是持久化的 `retry_count`，失败转换将该计数加一。`willRetry=true` 表示 `next_retry_at` 有限，已安排重试。失败行在 `next_retry_at <= now()` 后符合再次领取的时间条件。缺少实际再次领取、执行和成功记录，也没有具体重试时刻。依据为 `inputs/db-row.json` 第 1 行、`inputs/runner-excerpts.txt` 第 20–22 行及 `inputs/authority-excerpts.txt` 第 10–12、18–22 行。

**Q7 成功与完成**  
选定读数为 `status=failed`、`result=null`、`complete=false`；`complete` 表示 `completed_at IS NOT NULL`，所以该投影中没有完成时间。业务成功未见证据，已知状态止于该条失败读数，任务后续最终状态未知，UI 状态无证据。成功完成需要独立的转换持久化状态、结果和完成时间。依据为 `inputs/db-row.json` 第 1 行、`inputs/runner-excerpts.txt` 第 17–22、36–37 行及 `inputs/authority-excerpts.txt` 第 6、24–25 行。

**Q8 状态约束**  
领取可处理待领取、租约过期的 `leased`/`acked` 以及已到重试时间的 `failed` 项，同时要求 `next_retry_at <= now()`，将状态设为 `leased` 并设置租约。ACK 要核对事件 ID、租约所有者和状态/租约有效性，要求回复时设为 `acked` 并延长租约。失败转换要求匹配事件、处于 `leased` 或 `acked`、租约所有者匹配且租约未到期，转换后清空租约。这些约束来自源码摘录，未提供运行抓包或原始 SQL 执行轨迹。依据为 `inputs/authority-excerpts.txt` 第 10–22 行。

**Q9 观察边界**  
脚本调用 `wait_row TASK-C02 completed 350`，匹配到 `completed` 或 `failed` 行都会停止轮询。每轮未匹配后休眠 0.35 秒，循环结束时再读取一次并返回 1。参数 350 是最大循环次数。若全部 350 轮均未命中，单是脚本要求的休眠累计便是 122.5 秒，另有查询和其他开销。选定运行的实际轮询时长及次数未记录，整次命令用时和退出码也无法区分匹配失败行后退出及耗尽循环后末次查询返回这两条分支。后置断言期待 `completed`、ACK、完成时间和符合 schema 的输出。依据为 `inputs/runner-excerpts.txt` 第 13–15、24–37 行及 `inputs/run-output.txt` 第 3–5 行。

**Q10 来源和脱敏**  
运行与数据库投影指向 2026-11-07 联调存档第 1678 行；基础脚本来自该存档第 1394 行，真实 Profile 变更依据第 1678 行。两处原始行的 SHA-256 在来源文件中登记。原始行未交付，无法从本材料重算其指纹。Authority 摘录关联固定历史提交，Worker 摘录关联指定实现文件第 150–210 行。两次对 `SHA256SUMS` 中五份交付摘录的 SHA-256 校验均通过。输出中事件 ID 统一为 `TASK-C02`。人工核对并筛查常见 UUID 和认证信息格式，输出未见原始事件标识、认证信息、原始命令或客户数据。依据为 `provenance.md` 第 5–10 行及 `SHA256SUMS` 第 1–5 行。

## 4. 复核与补漏

- 逐字段复核了 `db-row.json` 原始摘录与 runner 的查询投影。八个字段的初稿读数均确认。Q3 补明 Worker 源码的 ACK 回执等待条件和具体回执缺口，Q5 补明重试字段投影、更新约束，以及同一事件 ID 的成功转换回执语义。
- Q9 补明耗尽循环情况下的累计休眠、后置断言的要求，以及为什么现有退出码和用时无法区分两条退出路径。122.5 秒来自参数计算，实际等待时长及循环次数仍未知。
- Q10 复验五份摘录的 SHA-256，区分了可重算的摘录指纹和仅登记的上游原始行指纹。对输入以及报告和初稿做了常见认证信息和原始标识格式筛查，并人工核对输出中的保留标识。交付件仅使用脱敏事件 ID，来源提交标识和 SHA-256 用于溯源。
- 复核未改变数据库读数的判断。仍缺原始发布回执及派发、ACK、失败和 accepted 帧，provider 内部根因与独立用时，后续重试执行或成功记录，任务最终状态及 UI 证据，以及可独立计算原始行指纹的存档内容。
