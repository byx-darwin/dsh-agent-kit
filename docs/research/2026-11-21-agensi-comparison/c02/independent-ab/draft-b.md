## 3. 检查判断初稿

**Q1 环境和身份**  
本案使用真实连接的 dsh 0.2.1-rc.2 原生 Profile 和 PostgreSQL 持久化数据，Profile 配置为 `claude-code`。业务提示输入则是合成 HTTP 检查观察。只追踪选定一次运行的脱敏事件 `TASK-C02`。依据为 `inputs/run-output.txt` 第 1 行、`inputs/runner-excerpts.txt` 第 1–4、11、14–22 行、`inputs/db-row.json` 第 1 行及 `provenance.md` 第 10 行。

**Q2 发布**  
所保留的调用路径使用 `POST /internal/v1/agent-events`，请求的 `event_type=agent_task`、`reply_required=true`。Authority 源码将该入口映射到 `PublishHandler`。脚本用 `curl -fsS` 并丢弃响应体，材料未保留原始 HTTP 状态、回执体。依据为 `inputs/runner-excerpts.txt` 第 6–10、13–15 行及 `inputs/authority-excerpts.txt` 第 2 行。

**Q3 派发**  
运行输出证实 Profile 已连接。相同事件 ID 行的 `acked=true` 表示该任务的 `acked_at` 已持久化。源码显示 Authority 领取后发送 `kind="event"`，收到任务 ACK 后更新记录。摘录未提供原始派发帧和 ACK 帧。依据为 `inputs/run-output.txt` 第 1 行、`inputs/db-row.json` 第 1 行、`inputs/runner-excerpts.txt` 第 17–22 行及 `inputs/authority-excerpts.txt` 第 3–5、14–16 行。

**Q4 超时**  
数据库读数中的实际错误码为 `task_deadline`。Profile 的任务配置预算为 `deadlineMs=120000`，而工具记录的是整次命令用时 `124.830819208` 秒及退出码 `1`。Worker 源码可以在任务剩余预算耗尽时产生该错误，也可把 provider 超时映射为相同错误。选定运行的具体触发分支、provider 内部根因和独立用时未知。依据为 `inputs/db-row.json` 第 1 行、`inputs/runner-excerpts.txt` 第 1–4 行、`inputs/run-output.txt` 第 3–5 行及 `inputs/worker-excerpts.txt` 第 2–5 行。

**Q5 失败回传**  
`TASK-C02` 的持久化行显示 `status=failed`、`error=task_deadline`、`acked=true`、`retries=1`、`willRetry=true`，查询按相同事件 ID 将 `last_error` 投影为 `error`。Worker 可使用该错误发送失败响应。Authority 将 `kind="failed"` 交给 `FailAgentEvent`，SQL 写入失败、错误和重试属性，成功转换会返回 `kind="accepted"`。数据库与源码相互印证该事件的失败已落库，原始失败帧和 accepted 回执缺失。依据为 `inputs/db-row.json` 第 1 行、`inputs/runner-excerpts.txt` 第 17–22 行、`inputs/worker-excerpts.txt` 第 2–6 行及 `inputs/authority-excerpts.txt` 第 7–8、18–22 行。

**Q6 重试**  
`retries=1` 是持久化的 `retry_count`；失败转换将该计数加一。`willRetry=true` 表示 `next_retry_at` 有限，已安排重试。失败行在 `next_retry_at <= now()` 后符合再次领取的时间条件。缺少实际再次领取、执行和成功记录，也没有具体重试时刻。依据为 `inputs/db-row.json` 第 1 行、`inputs/runner-excerpts.txt` 第 20–22 行及 `inputs/authority-excerpts.txt` 第 10–12、18–22 行。

**Q7 成功与完成**  
选定读数为 `status=failed`、`result=null`、`complete=false`；`complete` 表示 `completed_at IS NOT NULL`，所以该投影中没有完成时间。业务成功未见证据，已知状态止于该条失败读数，任务后续最终状态未知，UI 状态无证据。成功完成需要独立的转换持久化状态、结果和完成时间。依据为 `inputs/db-row.json` 第 1 行、`inputs/runner-excerpts.txt` 第 17–22、36–37 行及 `inputs/authority-excerpts.txt` 第 6、24–25 行。

**Q8 状态约束**  
领取可处理待领取、租约过期的 `leased`/`acked` 以及已到重试时间的 `failed` 项，同时要求 `next_retry_at <= now()`，将状态设为 `leased` 并设置租约。ACK 要核对事件 ID、租约所有者和状态/租约有效性，要求回复时设为 `acked` 并延长租约。失败转换要求匹配事件、处于 `leased` 或 `acked`、租约所有者匹配且租约未到期，转换后清空租约。这些约束来自源码摘录，未提供运行抓包或原始 SQL 执行轨迹。依据为 `inputs/authority-excerpts.txt` 第 10–22 行。

**Q9 观察边界**  
脚本调用 `wait_row TASK-C02 completed 350`，匹配到 `completed` 或 `failed` 行都会停止轮询。每轮未匹配后休眠 0.35 秒，循环结束时再读取一次并返回 1。参数 350 是最大循环次数，无法当作实际观察时长。整次命令用时和退出码也无法判定具体轮询退出分支。依据为 `inputs/runner-excerpts.txt` 第 13–15、24–37 行及 `inputs/run-output.txt` 第 3–5 行。

**Q10 来源和脱敏**  
运行与数据库投影指向 2026-11-07 联调存档第 1678 行；基础脚本来自该存档第 1394 行，真实 Profile 变更依据第 1678 行。两处原始行的 SHA-256 在来源文件中登记，原始行未交付。Authority 摘录关联固定历史提交，Worker 摘录关联指定实现文件第 150–210 行。对 `SHA256SUMS` 中五份交付摘录的 SHA-256 校验全部通过。报告使用脱敏事件 ID，省略原始命令、认证信息和客户数据。依据为 `provenance.md` 第 5–10 行及 `SHA256SUMS` 第 1–5 行。
