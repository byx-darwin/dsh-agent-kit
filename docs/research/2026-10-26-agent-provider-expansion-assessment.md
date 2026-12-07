# ACP 与 Harness Agent 扩展评估

评估日期：2026 年 10 月 26 日。评估对象为当前 dsh-agent-kit 源码 `e2afbd157815624b77b867d2db8498162e15c1d8`，范围包含通用 ACP、DSH SDK，以及 Gemini CLI、OpenCode、Qwen Code 的接入条件。本轮核对发布包和接口、运行现有任务测试，不开发功能、不修改 Profile、不安装或登录外部 Agent、不创建 Issue。

## 一 结论与建议顺序

**两条路径都具备接入基础，可以进入独立验证阶段；目前不能列为本项目正式支持。** 核心任务接口已经按 provider 名称查找实现，新增后端不必复制任务队列、超时和输出校验。需要补齐的是运维发现、明确的能力说明、权限核验和真实后端验收。

建议先验证 **DSH SDK 运行 Harness 自身 Agent**，用于后台只读分析和业务自动化；再以 **通用 ACP 接入一个外部 Agent**，通过后逐个增加 Gemini CLI、OpenCode、Qwen Code 的已验收配置。`spawn`、`fork` 的会话型扩展另行评估。

| 路径 | 产品价值 | 接口判断 | 当前交付判断 |
| --- | --- | --- | --- |
| DSH SDK | 独立配置模型、工具与 Profile，适合业务专用 Agent | 三个核对版本均提供一次性 start，与 Kit 调用形状基本吻合 | 优先 PoC，尚无真实子运行验收 |
| 通用 ACP | 复用一套后端接多个 ACP Agent | 三个核对版本均有 start；需验证握手、权限、输出与清理 | 第二条 PoC 路径，不能承诺所有 ACP 实现通用兼容 |
| Gemini CLI | 扩大外部 Agent 选择 | 官方有 ACP 模式 | 候选，未实机联调 |
| OpenCode | 扩大外部 Agent 与模型选择 | 官方有 ACP 模式 | 候选，未实机联调 |
| Qwen Code | 增加另一种外部 Agent 选择 | 官方有 ACP 模式 | 候选，未实机联调 |
| Harness spawn 与 fork | 本地会话及上下文复用 | 与 Kit 当前 one-shot 接口有边界差异 | 暂不纳入本次直接扩展 |

选择 SDK 优先是工程判断：它允许业务部署明确配置子 Profile、模型与工具；ACP 的共通接口适合扩大覆盖面，但每个外部 Agent 的权限和协议行为仍要分别验证。此顺序不代表模型质量、速度或费用排名。

## 二 本次核对与证据层级

### 实际完成的工作

1. 核对我方任务调用、权限检查、输出提取、取消及管理检查实现。
2. 从 npm 下载并检查 9 个已发布包：ACP、DSH SDK、subagent，各取 `0.1.5-rc.3`、`0.1.7-alpha.2`、`0.2.1-rc.2`。检查实际打包的 JavaScript 和声明文件，而非只根据上游 master 判断。
3. 查询 npm dist-tags。查询时主 dsh 的 latest 为 `0.2.1-rc.2`，两个扩展包和 subagent 的 latest 为 `0.0.1-rc.1`；它们均另有 `0.2.1-rc.2`，next 为 `0.2.1-rc.3`。这些标签是时间快照。
4. 核对 Gemini CLI、OpenCode、Qwen Code 的官方 ACP 入口说明。
5. 在 Node.js 26.7.0 下运行现有 `tests/unit/agent-tasks.test.ts`，**40 项全部通过**。其中包含现代 provider.start 调用、缺少 one-shot start 时拒绝、Schema、权限、超时取消、并发和 usage 等路径；本轮没有重跑 Node 22/24 的完整矩阵。

### 尚不能据此声称的结果

上述测试主要使用替身 provider，不等于 ACP 握手或 DSH SDK 子进程已经跑通。当前执行环境的 PATH 未找到 `gemini`、`opencode`、`qwen`、`dsh` 命令；也未启动带真实模型凭据的隔离测试环境。因此尚无外部 Agent、真实模型、真实 provider 清理和实际费用证据。

“官方提供协议”“发布包里有入口”“我方核心测试通过”“真实 Agent 完成任务”应分别记录。前三项已有证据，最后一项留作后续 PoC 验收。

## 三 版本与接口兼容性

| 宿主版本组合 | subagent 调用方式 | ACP 发布包 | SDK 发布包 | 静态判断 |
| --- | --- | --- | --- | --- |
| 0.1.5-rc.3 | Kit 走 subagents.start(name, request) | 有 provider.start | 有 provider.start | 调用形状可对接；需要真实宿主验证 |
| 0.1.7-alpha.2 | Kit 走 subagents.start(name, request) | 有 provider.start | 有 provider.start | 同上，依赖版本应配套 |
| 0.2.1-rc.2 | Kit 直接调用 provider.start，并补绝对 cwd | 有 start，使用 request.cwd | 有 start，使用 request.cwd，并保留 origin cwd | 当前 Kit 已有该调用分支；真实后端尚未验收 |

后续试点先固定 **dsh、subagent、对应扩展包为同一套 `0.2.1-rc.2`**，锁定依赖并记录 Node 版本；其他兼容版本作为后续矩阵。首次试点不同时扩大到全部历史版本，也不混用 master、next 和不同版本的 SDK 子运行时。

不能直接省略版本号安装扩展包：当前 latest 标签与主 dsh 的 latest 不一致。已发布版本存在，不等于该版本与任意 Host/CLI 组合都已验证。

### 关键接口事实

- Kit 的 `provider` 是字符串，执行时通过 `getProvider(name)` 查找，不在核心执行处限制为两个名称。
- 0.2 路径要求提供 `start()`。只有可续接会话接口的 provider 会被明确拒绝。
- 请求中的 parent 是一个最小对象，主要包含任务目录。此次检查的 ACP 和 SDK 后端只需相应目录信息，尚不要求完整父会话；扩展到继承历史的后端不能沿用这个假设。
- 当前 Kit 请求级路由只透传 `model`，没有暴露 SDK 支持的 provider、reasoningEffort、maxTokens 等完整请求参数。首版可通过 provider 实例配置固定这些值，不应宣称已支持所有动态路由参数。

## 四 通用 ACP 路径

### 可复用的部分

上游 ACP 后端负责启动本机子进程、初始化协议、创建会话、发送任务、收集最终助手文字及资源清理。Kit 继续负责外部数据包装、任务排队、执行时限、输出提取与 Ajv 校验，无需每个外部 Agent 重写这几项通用逻辑。

注册不同实例名称即可区分不同 Agent，例如一个实例配置 Gemini CLI，另一个配置 OpenCode。实例名称需要与 declaredPermissions 和任务选择一致；“安装了同一个 ACP 包”不能证明全部实例都已配置或能够执行。

| 候选 | 官方入口 | 对我们仍需验证的内容 |
| --- | --- | --- |
| Gemini CLI | `gemini --acp` | 协议握手、登录、工作目录、权限、最终输出和取消 |
| OpenCode | `opencode acp` | 同上，以及具体 CLI 版本的配置和模型选择 |
| Qwen Code | `qwen --acp` | 同上，以及其原生权限配置与登录方式 |

这些命令用于说明官方协议入口，不是已完成部署的配置。首个候选由实际试用方可提供的账号、模型与独立测试条件决定，不以模型品牌先后作为质量判断。

### 能力限制

核对的 ACP 包不声明请求级 model 选项、原生 outputSchema 或工具过滤能力。模型通常由子 Agent 自己的启动配置选择；在 Kit 调用中填写 model，不能据此承诺 ACP 子 Agent 会切换模型。首版应明确提示该能力不支持，避免用户误判参数生效。

结构化结果可走现有回退：要求最终答案为 JSON，Kit 提取并按 Schema 校验；不符合即失败。该方式能够校验结果形状，不能保证模型一定按格式输出，也不能证明内容正确。

当前后端主要收集最终助手文字。不能把外部 CLI 的完整工具执行过程、思考过程、原生结构化输出、成本统计或可恢复会话当成统一已支持能力。Kit 自己的 queued、started、finished 可以照常呈现。

### 权限与运行边界

ACP 后端提供 `permission: reject | allow`，默认拒绝权限请求。它只处理子 Agent 发来的权限询问；不等于对其所有工具强制只读，也不能代替子 Agent 的原生权限控制。Kit 对无工具过滤能力的 provider 要求 declaredPermissions，该声明是对实际配置的核验记录。

首版仅接入只读分析，使用独立目录和明确的工具/权限配置；验证一个受禁止的写操作确实被阻止。不能简单把 permission 改为 allow 来消除运行错误，再继续宣称只读。

此 ACP provider 通过本机子进程与 stdio 工作，并没有因此获得远程机器工作区或跨主机进程管理能力。子 Agent 调用远端模型服务与远程执行 Agent 是不同的部署方式。

## 五 Harness 自身 Agent 路径

### 可复用的部分

DSH SDK 后端为每次任务启动独立 Harness 子运行时。其 Profile、工具、模型路由与凭据由子配置确定，适合把业务分析能力封装为专用 Agent，而不要求用户必须使用某个外部编码 CLI。

它提供一次性 start，声明支持 agentOptions，但不提供原生 outputSchema 或父级强制工具过滤。Kit 可以继续用现有 JSON 回退和 Schema 校验；子运行时的工具与权限需要实际配置并验证。

### 必须准备的条件

- 独立、绝对路径的 `dshHome`，避免嵌套运行时沿用个人工作 Profile 或凭据。
- 可加载的子 Profile 与 patch，以及与 SDK 后端匹配的子 CLI 版本；显式指定 `dshBin` 时验证实际入口文件。
- 明确的模型 provider、模型、输出上限和必要环境变量。父进程会清理疑似凭据，子环境需按用途显式提供。
- 子运行时支持后端所需的 `session/wait`；版本错配时不能把普通握手通过当成整个执行协议兼容。
- 工具权限、只读约束与 declaredPermissions 一致；不能依赖一份空任务目录来充当文件系统权限隔离。

### 适合与不适合的首轮用途

适合固定输入的告警分析、分类、证据整理和业务报告生成。Agent 的实际工具由业务 Profile 配置，可按场景使用，无需先引入代码修改能力。

首轮不承诺跨重启续跑、长会话、自动修复生产资源或完整子会话历史展示。每次新建运行时有启动成本，是否适合高频短任务需要测量首任务和连续任务的耗时，不能预设它一定更快或更便宜。

## 六 我方需补齐的共同工作

### 1 运维发现和健康检查

`admin/src/checks/agent-tasks.ts` 当前只列 claude-code 和 codex。仅配置 ACP 或 SDK 时，doctor 仍可能报告“未安装 claude-code 或 codex provider”；自定义实例名和外部 CLI 也不会被完整核验。

后续要分别检查已安装模块、配置的 provider 实例、运行时注册、可用执行接口、命令或子入口、所需凭据/权限。离线 doctor 只能判断离线事实；在线检查才查询运行时注册，不能把模块存在直接标成可执行。

优先修正有限后端的检查与描述，保留可扩展的数据结构；无须为两个新增路径先建立插件市场或大规模自动发现框架。现有 Claude Code、Codex 路径应继续兼容。

### 2 能力与输出说明

管理页和文档说明是否支持请求级模型、原生 Schema、工具限制、usage、续接。缺少 usage 必须显示未知，不能计为零费用；Schema 合法和业务判断正确分别展示。扩展不能把工具过滤能力的缺失隐藏成“所有 Agent 统一只读”。

### 3 取消与清理

现有 Kit 会在超时或中止时退出等待并调用 run.dispose，上游两条路径也有子进程关闭与升级终止逻辑。静态代码只能证明机制存在，无法证明某个具体 CLI、插件或 Windows 进程树一定按预期退出。

PoC 需覆盖启动中取消、执行中取消、正常完成、超时、子进程崩溃和清理失败。记录真实进程退出，不能只检查本地 Promise 已结束；也不能把 dispose 出错后的日志警告当成整个进程树已清理成功。

### 4 时限与业务回传

Kit 的执行 timeout 从获得并发槽后开始。对 ncgo 等有租约的业务，仍需从收到事件起设置包含排队、执行和回传的总截止期；扩展 Agent 后不能因此绕过 Issue #14 的租约和幂等要求。

业务事件、重试与结果仍由业务系统负责。本次 provider 扩展无需再建一套可靠事件队列。

## 七 后续验证方案与工作量

### 建议按以下顺序实施

| 步骤 | 工作与产物 | 验收门槛 | 粗估 |
| --- | --- | --- | --- |
| 1 共同准备 | 固定 0.2.1-rc.2 组合，补 provider 检查与能力说明、隔离测试模板 | 自定义名称可辨认，旧两条路径不受影响 | 1 至 2 人日 |
| 2 SDK PoC | 一个独立子 Profile 执行只读分析并返回 Schema 结果 | 真实模型成功，写操作被阻止，取消后子进程退出 | 2 至 4 人日 |
| 3 ACP PoC | 接入一个实际可提供测试条件的外部 Agent | 真实握手、最终输出、权限、失败与清理均通过 | 3 至 5 人日 |
| 4 扩大 ACP 名单 | 复用通用路径核验其他 CLI，并记录版本和配置 | 每个 Agent 独立通过同一验收矩阵 | 每个约 1 至 2 人日 |

首个 SDK 与首个 ACP 验证合计约 **6 至 11 工程人日**，包含必要测试和文档；不含模型账号准备、平台等待、持续会话改造和生产部署。估算基于熟悉本项目的工程师，具体工期由 PoC 发现调整，不作为已承诺排期。

### 验收矩阵

| 场景 | 必须得到的证据 |
| --- | --- |
| 版本与装载 | 从固定包组合加载，Host 与子 CLI 版本可查；不依赖开发目录隐式链接 |
| 真实成功 | 固定脱敏输入经真实 Agent 返回结果，Schema 与业务允许值均通过 |
| 格式错误 | 非 JSON、缺字段或类型不符明确失败，不伪装成成功输出 |
| 模型选择 | SDK 请求级 model 与实例默认行为可解释；ACP 不支持的请求级选项明确提示 |
| 只读约束 | 禁止的写操作被实际权限系统阻止；声明本身不算证明 |
| 登录或凭据错误 | 可定位阶段，日志不出现密钥或完整输入 |
| 启动与运行取消 | 本地任务结束且对应子进程实际退出，目录清理符合约定 |
| 清理失败 | 任务与诊断明确保留失败事实，不声称完全退出 |
| 排队与截止期 | 队列等待计入业务总时限，不在租约失效后确认成功 |
| 计量与过程 | 已有生命周期可见；未返回的 usage、工具过程不被虚构 |
| 业务闭环 | 另按 Issue #14 验证真实 ncgo 落库；provider 单独成功不能替代 |

正式支持名单按验收结果维护。通用 ACP 的第一个成功实例只能证明这套版本与配置可用，不能直接把其他三个 CLI 全部勾选为已支持。`spawn`、`fork` 如需接入，应单独明确完整父上下文、会话 activation、结果收集及取消所有权，再评估接口改造。

## 八 后续决策

本次建议为：**同意进入小范围 PoC 规划，优先 SDK，再验证一个 ACP Agent；暂不承诺全 Agent 兼容或生产可用。** 当前最具体的我方缺口是 provider 运维发现与真实验收，而非重写任务执行服务。

本轮只新增评估文档；不安装 Agent、不写入用户凭据、不启动真实模型任务、不调整现有 Profile，也不自动创建新的 Issue。实施时可把“通用准备与首个真实闭环”合并为可独立验收的工作项，其余 Agent 逐个追加验收记录。

## 附录 依据

### 我方固定源码

- [provider 类型与请求形状](https://github.com/byx-darwin/dsh-agent-kit/blob/e2afbd157815624b77b867d2db8498162e15c1d8/src/agent-tasks/subagent-types.ts)。
- [provider 查找 权限与 Schema](https://github.com/byx-darwin/dsh-agent-kit/blob/e2afbd157815624b77b867d2db8498162e15c1d8/src/agent-tasks/service.ts#L160-L185)，[现代一次性调用](https://github.com/byx-darwin/dsh-agent-kit/blob/e2afbd157815624b77b867d2db8498162e15c1d8/src/agent-tasks/service.ts#L318-L329)。
- [当前仅识别两个 provider 的运维检查](https://github.com/byx-darwin/dsh-agent-kit/blob/e2afbd157815624b77b867d2db8498162e15c1d8/admin/src/checks/agent-tasks.ts#L3-L28)。
- [现有任务测试](https://github.com/byx-darwin/dsh-agent-kit/blob/e2afbd157815624b77b867d2db8498162e15c1d8/tests/unit/agent-tasks.test.ts)。本次执行为 40 项通过，使用替身后端的范围见测试实现。

### 固定发布包

- ACP 元数据：[0.1.5-rc.3](https://registry.npmjs.org/@deepseek-ai%2Fdsh-subagent-acp/0.1.5-rc.3)、[0.1.7-alpha.2](https://registry.npmjs.org/@deepseek-ai%2Fdsh-subagent-acp/0.1.7-alpha.2)、[0.2.1-rc.2](https://registry.npmjs.org/@deepseek-ai%2Fdsh-subagent-acp/0.2.1-rc.2)。核对实际产物 `lib/index.js` 和 `lib/types/index.d.ts`。
- SDK 元数据：[0.1.5-rc.3](https://registry.npmjs.org/@deepseek-ai%2Fdsh-subagent-dsh-sdk/0.1.5-rc.3)、[0.1.7-alpha.2](https://registry.npmjs.org/@deepseek-ai%2Fdsh-subagent-dsh-sdk/0.1.7-alpha.2)、[0.2.1-rc.2](https://registry.npmjs.org/@deepseek-ai%2Fdsh-subagent-dsh-sdk/0.2.1-rc.2)。核对实际产物 `lib/index.js` 和 `lib/types/index.d.ts`。
- subagent 元数据：[0.1.5-rc.3](https://registry.npmjs.org/@deepseek-ai%2Fdsh-subagent/0.1.5-rc.3)、[0.1.7-alpha.2](https://registry.npmjs.org/@deepseek-ai%2Fdsh-subagent/0.1.7-alpha.2)、[0.2.1-rc.2](https://registry.npmjs.org/@deepseek-ai%2Fdsh-subagent/0.2.1-rc.2)。用于核对旧 start 与现代 startActivation、provider.start 的接口差异。

### 官方说明

- [Harness ACP 后端](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/subagent/subagent-acp/README.md)。
- [Harness SDK 后端](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/subagent/subagent-dsh-sdk/README.md)。
- [Gemini CLI ACP](https://geminicli.com/docs/cli/acp-mode/)。
- [OpenCode ACP](https://dev.opencode.ai/v2/docs/cli/acp/)。
- [Qwen Code ACP](https://qwenlm.github.io/qwen-code-docs/en/users/integration-zed/)。
- [既有 ncgo 联动 Issue #14](https://github.com/byx-darwin/dsh-agent-kit/issues/14)。

官方 master 文档可能继续变化；本评估的版本接口判断以已下载的固定 npm 版本产物为准。
