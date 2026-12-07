# C02 · ncgo Agent 任务离线复盘

范围为 2026-11-07 的一次历史联调。任务使用合成业务输入，实际运行了 ncgo 服务、PostgreSQL 和 DSH Profile，Worker 使用原生 Claude Code 配置。案例用 `TASK-C02` 代替事件 ID，只选取一次运行的证据。原始认证材料、连接地址、软件目录和无关任务均已省略。

[A/B 操作说明](protocol.md)列出交付要求。[来源说明](provenance.md)记录采集依据。操作输入在 [inputs](inputs/)，由独立的控制台、数据库、测试脚本及代码片段构成。两条路径分别从这些片段整理证据，使用同一份指纹清单确认输入一致。

[实测结果和漏项对照](results.md)记录两条 Agent 路径的交付物，[计时明细](measurements.json)保留各段时间边界。

[独立 Agent 复跑](independent-ab/comparison.md)记录两次空白上下文的计时、初稿、终稿及漏项核对。
