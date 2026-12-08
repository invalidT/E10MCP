# 对标官方 eteams 连接器的改造清单

> 目标产品形态：**私有化 E10 的通用连接器插件**（不做 E9、不做公有云 eteams）。
> 参考对象：`weaver-eteams-connector` v1.0.3（官方，230 文件 / 22 个业务 skill）。
> 本文把官方的五大设计模式逐条落到本项目，给出可执行的改造项、优先级与验收标准。

## 0. 一句话定位

官方 = 标准插件骨架 + CLI 独占凭证 + **22 个办事话术** + 记忆 + 严谨写确认。
本项目 = 标准插件骨架 + CLI + **通用接口检索**。
**差距不在底座，而在"业务封装层"与"越用越顺手的机制"。**

## 1. 现状对照表

| 官方模式 | 本项目现状 | 结论 |
| --- | --- | --- |
| `plugin.json` + `ai.workbuddy/cli.json` 连接器骨架 | 已有，字段几乎一致 | ✅ 对齐 |
| CLI 独占凭证，Agent 禁止 curl/fetch | 已有，`e10-shared` 明确"令牌只能 CLI 持有" | ✅ 对齐 |
| 单一共享底座 `weaver-e10-shared`（181 行 + 5 个 reference） | 有 `e10-shared`（116 行 + 9 个 reference，但多为接口速查） | ⚠️ 规则厚度不足 |
| `prepare → apply` 两段式写确认 + continuation | 仅有"写前复述确认"的文字约定，**无机制** | ❌ 缺 |
| 记忆系统 `memoryPrompt` / `memoryExtract` | 完全没有 | ❌ 缺 |
| 渲染契约 `finalMarkdown` / `renderMarkdown` / refId | 有 JSON envelope 与体积控制，无"CLI 算好话术" | ⚠️ 缺 |
| 22 个业务 skill（按场景封装命令 + 话术） | 11 个能力域，多为"接口说明"而非"办事话术" | ❌ 核心差距 |
| 连接器的 `--is-connector` 判据表 | 有基础支持，无 skill 层的判据规则 | ⚠️ 缺 |
| 超时与重试预算表 | 有（7 节），较接近 | ✅ 基本对齐 |
| 环境自检 `--version` / `doctor` | 有 | ✅ 对齐 |

## 2. 改造清单（按优先级）

### P0 —— 决定产品能否成立

#### P0-1 建立"业务域 skill"范式，替代"接口能力域 skill"

**问题**：现有 `e10-org` / `e10-workflow` 等是"这个域有哪些接口"的说明，用户说一句自然语言，智能体要自己拼参数。官方是每个业务域都有**固定任务入口 + 话术路由 + CLI 命令**。

**改造**：
- 新建 skill 模板 `docs/skill-template.md`，规定每个业务 skill 必须包含：
  1. `## 适用场景`（口语触发词）
  2. `## 任务入口`（收到任务后的固定第一步，如先并行读 shared + 记忆 + 能力探测）
  3. `## 选哪个命令`（自然语言意图 → 命令的路由表）
  4. `## 标准处理链`（每类意图的标准动作序列）
  5. `## 渲染规则`（回复用户的话术口径）
  6. `## 错误处置`（失败/超时/登录失效的分支）
- 选 2 个域先做样板：`e10-workflow`（最高频）、`e10-org`（最基础）。
- 其余 9 个域按模板补齐。
- **每个业务 skill 的 frontmatter 增加** `ai.workbuddy.cliHelp`、`dependencies`、`version`。

**验收**：给用户一句"我有哪些待办"，智能体无需思考接口 id，直接按模板走命令并渲染清单；对照官方 `weaver-e10-workflow` 的 task entry 结构。

#### P0-2 CLI 增加 `prepare → apply` 写确认机制

**问题**：现在写操作靠 skill 文字提醒"先向用户复述"，没有机制保证，也没有防篡改。

**改造**（CLI 层，`src/commands/`）：
- 新增 `e10 api prepare <operation> --input-json ...`：
  - 返回 `{ preview, continuation, expiresInSeconds, operation }`
  - `preview` 包含目标对象、变更内容、风险、关键参数（**不含令牌**）
  - `continuation` = HMAC 签名（绑定 baseUrl / profile / userId / 入参指纹 / 时间戳），有效期 5 分钟
- 新增 `e10 api apply --continuation <...> --yes`：
  - 校验 continuation 签名、过期、上下文一致
  - 通过才执行真实调用，返回 CLI 回查结果
- 在 `e10-shared` 的"高风险写操作"章节改成强制流程：
  `prepare` → 展示 preview → 用户确认 → `apply` → 回查为准。
- `src/errors.js` 增加 `write_uncertain` / `confirmation_required` 两类结构化错误。

**验收**：`workflow.approve` 不传 continuation 直接调用被拒绝；prepare 返回的 preview 不含任何凭据；过期/篡改的 continuation 被拒绝。

### P1 —— 决定产品好不好用

#### P1-1 记忆系统

**问题**：官方通过 workflow 域的 memoryPrompt / memoryExtract 两个 operation 把"业务别名→工作流 ID""字段含义""选项值"存起来，越用越懂客户 OA。本项目每次都从零开始。

**改造**：
- CLI 新增 `e10 memory get|set|extract`，存储位置沿用 `~/.e10-mcp`（按 profile 隔离）。
- `e10 memory get` 返回当前用户身份、OA 版本、业务别名映射、常用字段语义。
- `e10 memory extract --msg-list '...'` 从一轮对话里抽取语义事实（可在 CLI 内做规则抽取，不必依赖大模型）。
- 每个业务 skill 的"任务入口"增加：新一轮对话先 `e10 memory get`，任务结束判断并 `e10 memory extract`。

**验收**：客户说"帮我提交问题流程"，第二次直接解析到工作流 ID，不再问；记忆文件不含凭据。

#### P1-2 渲染契约

**问题**：现在 skill 让智能体自己"列成清单、不要贴 JSON"，每个 skill 各写一遍，口径不一。官方是 CLI 直接算好 `finalMarkdown`，智能体原样输出。

**改造**：
- `src/output.js` 增加 `render` 能力：operation 可在 catalog 里声明渲染模板，或 CLI 对常见列表（todo/done/org users/crm list）内置卡片渲染。
- `e10 api call <operation> --json` 的 envelope 增加 `renderMarkdown` 字段（可选）。
- 大结果（超过预算）落盘并返回 `{ refId, summary, fields }`，与官方 `json-output-contract` 一致。
- `e10-shared` 的输出契约章节改成：有 `renderMarkdown` 必须原样输出，没有才按摘要规则自行组织。

**验收**：`workflow todo --json` 返回可直接呈现的卡片文本；超长列表返回 refId 而非整段 JSON。

#### P1-3 强化共享底座

**问题**：当前 `e10-shared` 缺连接器判据、CLI 独占的强约束、环境分支处置。

**改造**：把官方 shared 的这些章节迁移过来（按本项目 CLI 名改写）：
- 连接器模式 `--is-connector` 判据表（用户级 vs 连接器级）
- 安装前版本检查（`e10 --version` vs `npm view e10-mcp version`）
- CLI 独占凭证的强规则（Agent 禁止读取 `~/.e10-mcp`、禁止 curl/fetch/浏览器自动化）
- 浏览器 OAuth 防挂起（超时预算、不做无界等待）
- Reference 强触发索引（触发条件 → 必读文档）
- 安全规则逐条化（禁止索取/展示任何凭据）

**验收**：`e10-shared` 达到官方同等厚度；任一业务 skill 不再重复写这些规则。

### P2 —— 决定产品完整度

#### P2-1 业务域按场景封装（官方 22 域 → 私有化 E10 优先级）

**问题**：406 个接口是能力清单，不是"一句话办事"。

**改造**：按私有化 E10 客户的高频场景，优先封装：
| 业务域 | 对应 operation 范围 | 优先级 |
| --- | --- | --- |
| 流程 | todo/done/detail/approve/reject/create | P0（样板） |
| 组织人员 | 部门树、搜人、人员详情 | P0（样板） |
| 表单数据 | 分类/字段/数据增删改查 | P1 |
| 文档知识 | 目录、上传下载、搜索 | P1 |
| 会议日程 | 会议室、建会、日程 | P2 |
| 消息通知 | 消息、公告 | P2 |
| CRM / 项目 / 考勤 | 按客户需求排期 | P3 |

每个域产出：skill + references + 话术路由 + 渲染模板。

#### P2-2 分发方式产品化

**问题**：现在 README 让用户 `npm link`，是开发态。

**改造**：
- 把 CLI 发布到 npm（包名建议 `e10-work-cli` 或 `e10-mcp-cli`），`cli.json` 的 init 改成 `npm install -g <包名>`。
- 增加 `versionCheck`、`minVersion`。
- 插件包按官方结构：`plugin.json` + `ai.workbuddy/cli.json` + `skills/` + `ai.workbuddy/assets/icon.svg`。
- 增加 `e10 skills install|list` 命令，支持业务 skill 单独安装（官方有 `weaver-work-cli skills install`）。

**验收**：客户在 WorkBuddy 里点"连接"即可完成安装+授权，不需要手动 npm link。

#### P2-3 一键连接（已做，需并入正式流程）

`e10-connect` skill 已实现"只给地址 + 浏览器输账密"，但仍是独立 skill。需：
- 并入 `e10-shared` 的认证章节，成为默认入口。
- CLI 的 `e10 auth login` 与之对齐（复用浏览器自动化经验：React 原生 setter、jQuery route 替换）。
- 更新 `cli.json` 的 auth 命令，让连接器点"连接"走这条链路。

## 3. 明确不做的事（保持定位）

- ❌ 不做 E9（用户已明确）——删除或冻结现有 E9 相关代码与 skill 描述，避免分散。
- ❌ 不做公有云 eteams 特化（那是官方的地盘）。
- ❌ 不追求 22 个域全覆盖——先把 2 个样板做到官方水准，再按客户需求扩展。
- ❌ 不让智能体直接调接口（curl/fetch）——所有能力必须经 CLI。

## 4. 建议执行顺序

```
第 1 轮：P2-3 一键连接并入 + P1-3 共享底座强化   → 底座扎实
第 2 轮：P0-2 prepare/apply + P0-1 业务 skill 模板 → 机制成型
第 3 轮：P0-1 两个样板域（workflow / org）        → 可演示
第 4 轮：P1-1 记忆 + P1-2 渲染                    → 好用
第 5 轮：P2-1 扩域 + P2-2 npm 分发                → 产品化
```

## 5. 方向修正（2026-12-08，优先于以上全部）

用户明确了产品核心：**不是静态通用接口通道，而是"按真实系统沉淀能力包并版本化下发"**。
新增独立的 `docs/ENV-PACK.md` 作为最高优先级契约：

- 管理员登录 → `e10 distill` 探测真实环境 → 生成 zip 环境包 → 发布到专用空应用（唯一文件）；
- 使用者 `e10 sync` 下载 zip → 版本闸门：未下发/过期则禁止调用；
- 管理员新建应用/流程后重沉淀 + 版本 +1 → 全员必须重新 sync；
- 静态 catalog 降级为基线底板，环境包才是当前环境的真值来源。

此项优先于第 1-4 轮的所有内容，先做最小原型跑通。

## 6. 验收总标准

对照官方产品问一句：**"客户装了它，能不能像用官方 eteams 助手那样，一句话办完一件事，而且越用越顺手？"**
能，则改造完成；不能，则继续补业务封装层。
