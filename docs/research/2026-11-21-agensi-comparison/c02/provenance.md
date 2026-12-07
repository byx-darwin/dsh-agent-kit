# C02 来源与脱敏口径

| 输入 | 原始依据 | 处理 |
| --- | --- | --- |
| `run-output.txt`、`db-row.json` | 2026-11-07 本地联调存档，第 1678 行的命令运行结果。该原始行 SHA-256 为 `31b6e9a927d6b9dc71d8cb335a9c41d465c5663a532187f6b9c50c929b12c960`。 | 取连接标记、进程退出元数据、对应事件的一条 PostgreSQL 查询投影。只替换事件 ID。 |
| `runner-excerpts.txt` | 基础运行脚本来自同一原始存档第 1394 行，行 SHA-256 为 `401b776921dd74a5609e94ff5c3f8df162edf6d0f5019813bf52b5205921dbd7`。本次真实 Profile 的变更依据第 1678 行。 | 保留标志、查询字段和停止条件。用描述替换连接配置，移除提示正文、其他事件和启动命令。 |
| `authority-excerpts.txt` | ncgo-templates 历史 commit `f19e0e201e46808ed7faa1ac9e55dfb78b86c932` 的 BFF 路由、Authority 流处理和数据库查询模板。 | 摘录字段、条件和转换，省略模板转义及无关部分。用于解释实现，未替代运行记录。 |
| `worker-excerpts.txt` | 本仓库 `examples/ncgo-agent-worker/src/index.ts` 150–210 行的 Worker 实现，原运行中的 provider 和预算配置见脚本摘录。 | 概述与本案相关的 Worker 路径。源码可解释状态，不能证明具体条件分支。 |

原始依据为本项目既有联调存档。日期采用北京时间。只取选定运行的 PostgreSQL 行，另外一次测试中的同名事件、合成 provider 测试和成功的 Codex 任务均没有并入。报告不公开存档原始命令、认证信息或客户数据。
