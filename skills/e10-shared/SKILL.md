---
name: e10-shared
description: 泛微 E10 开放平台 CLI 的共享规则：命令可用性检查、连接器模式、授权边界、CLI 独占凭证、JSON 输出契约、大结果处理、高风险写入、安全红线与 reference 强触发路由。任何 e10-* 技能执行前都必须先读本文件。
metadata:
  ai.workbuddy.display_name: 泛微E10 CLI共享规则
  ai.workbuddy.display_name_en: Weaver E10 CLI Shared Rules
  ai.workbuddy.description_zh: e10 CLI 的底座规则：安装检查、连接器判据、授权、CLI 独占凭证、输出契约、危险操作确认、安全边界与文档路由。
  ai.workbuddy.description_en: Shared rules for the e10 CLI: installation checks, connector mode, authorization, CLI-only credentials, output contract, high-risk write confirmation, safety boundaries and reference routing.
  ai.workbuddy.version: 2.0.0
  ai.workbuddy.author: 泛微网络科技股份有限公司
  ai.workbuddy.requires: '{"bins": ["e10"]}'
---
# e10 CLI 共享规则

所有 `e10-*` 业务技能的底座。业务技能只描述「做什么」，命令形态、授权、输出与安全边界一律以本文件为准。
**开始前 MUST 先用 Read 工具读本文件**；本文件缺失或 CLI 不可用属于依赖缺失，必须向用户说明并确认后再补，不得凭猜测继续。

## 一、连接器模式：--is-connector

同一条 `e10` 命令，认证来源由 `--is-connector true` 区分。**只判断一次，本任务内所有命令沿用同一写法：**

| 本次任务的情形 | 是否传 `--is-connector true` |
| --- | --- |
| 用户明确使用连接器，或上下文要求用连接器完成任务 | **传** |
| 本次任务或上下文中直接选择单独技能 | **不传** |
| 用户没有明确说明 | **按正在运行的这份 Skill 是哪一级定**：用户级 → **不传**；连接器级 → **传** |

- **怎么分辨级别**：条目标 `(user)`、从 `~/.workbuddy/skills/` 加载的是**用户级**；标 `(connector)`、从连接器安装目录加载的是**连接器级**。
- 同名 Skill 只会运行**用户级**那一份（WorkBuddy 按 Skill 名去重、用户级优先），这种情况一律按用户级处理。
- 用户级 → CLI 读取**本机活跃 profile**；连接器级 → CLI 读取**连接器托管的认证与登录域名**。
- 连接器级**不要再写 `--profile` / `--base-url`**：认证与域名由连接器托管，手工指定会冲突。
- 漏传 `--is-connector` **不会报错**，但会退回本机活跃 profile，可能操作到与预期不同的租户——所以必须按上表判定。
- **本套 Skill 里的命令示例一律省略 `--is-connector`**（示例只示意参数形态）；执行前按上表判定，命中「传」的要在 `e10` 之后补 `--is-connector true`，且**本任务内每条命令都要带**。

## 二、开工前自检与版本检查

按顺序执行，**不要跳步、不要并发猜测**：

```bash
e10 --version          # 命令是否可用 + 接口目录版本
e10 doctor             # 环境、profile、凭据完整性
e10 auth status        # 是否已登录、令牌是否过期
```

- `e10: command not found` / 退出码 127 → 见 [`references/installation.md`](references/installation.md)，**先区分「装了但不在 PATH」与「确实没装」**，不要直接重装。
- 用户要求安装任一业务技能时，先比对 `e10 --version` 与 `npm view e10-mcp version`；本地落后时先询问是否升级，用户确认后执行 `npm install -g e10-mcp` 再继续。
- 任何 npm 安装 / 构建都要先取得用户明确同意，不得自行执行；失败即停止并报告，不加 `sudo`。
- `profile_missing` → 还没有配置 OA 环境，用 `e10 auth login --base-url <域名>`（见「四、授权」）。
- `auth status` 显示未登录 → 先授权，**不要**让业务命令自己撞一次 401。

## 三、CLI 独占凭证（最高优先级）

1. 令牌、cookie、app_secret、ETEAMSID **只能由 `e10` CLI 内部读取和消费**。Agent 禁止：
   - 读取、列出、打印、复制或解析 `~/.e10-mcp` 下的认证文件、config 或 Keychain；
   - 把认证值写进命令、日志、报告或对话；
   - 要求用户粘贴或在回复中展示、转述任何凭据。
2. **禁止绕过 CLI 直接 `curl` / `fetch` / 浏览器自动化访问 E10 业务接口**。所有业务能力必须经 `e10` 命令。
   - 唯一例外：`e10-connect` 的登录引导中，浏览器自动化仅用于让**用户自己在页面输入账密**，Agent 不读取密码明文；抓到的凭据立即交给 CLI 写入本机配置。
3. 用户问「有没有登录 / 连的是哪套 OA」时，用 `e10 auth status --json` / `e10 config show` 回答，**不要**去读 `~/.e10-mcp` 文件。
4. 多套环境用 `--profile <名称>` 区分；未指定时用 `config.current`，不要自行假设环境。
5. 环境中可能并存另一个 E10 CLI，其登录态**不会**被 `e10` 复用。可用性一律以 `e10 --version` 为凭，登录态一律以 `e10 auth status --no-check` / `e10 doctor` 为凭。

## 四、授权：只给地址，浏览器输账密

**默认入口是 `e10-connect` 的一键连接流程**（详见 [`../e10-connect/SKILL.md`](../e10-connect/SKILL.md)）：

1. 只向用户要 OA 地址（域名即可，补 `https://`）。**不要索要 corpid / app_key / app_secret / appid / spk**。
2. 用浏览器工具打开 `<BASE>/login`，让**用户自己在窗口里输入账号密码**；Agent 不替用户填、不读取密码明文。
3. 登录成功后，在浏览器上下文里自动探测系统类型、读取或创建应用凭据，交给 CLI 写入本机配置。
4. 授权入口只有三条：`e10 auth login`（浏览器授权页）、`e10 auth login --base-url <域名>`、`e10 auth set-token`（手工令牌）。业务技能不得自建登录流程。

### 浏览器 OAuth 防挂起

`e10 auth login` 会监听本地回调，最长等待 5 分钟。在 Agent 沙箱 / 托管环境中，外部浏览器无法回调容器回环地址，因此：

1. 登录类命令**限时等待**，出现 `Open browser login` / `Waiting for authorization callback` 等降级信号立即终止并反馈，不做无界等待。
2. 只有用户明确要求浏览器授权且确认 CLI 与浏览器同机时，才运行 `auth login`；超时未完成即终止。
3. 严禁不加限制地前台运行 `auth login` 并等待回调。

## 五、输出契约

- 默认：stdout 只输出接口返回的 `data`（美化 JSON），适合直接读。
- `--json`：stdout 输出完整 envelope，便于程序判断：

```json
{ "ok": true, "status": 200, "operation": { "id": "workflow.todo", "method": "POST", "path": "..." }, "data": { }, "message": { "errcode": "0" } }
```

- 失败：**stdout 为空，错误在 stderr**，退出码即错误大类：

| 退出码 | type | 含义 | 处置 |
| --- | --- | --- | --- |
| 0 | — | 成功 | 继续 |
| 2 | usage | 参数错、接口 id 不存在、缺少路径参数 | 按提示补参数，**不要重试原命令** |
| 3 | config | 未配置 profile / 缺凭据 | 引导用户配置或授权 |
| 4 | auth | 未登录、令牌失效、code 无效、IP 白名单 | 重新授权后**只重放一次** |
| 5 | api | 业务接口返回 errcode≠0 | 原样转述接口提示，**不要改写、不要绕过** |
| 6 | network | 连不上、超时、证书问题 | 检查地址/网络，最多重试 1 次 |

判断成功**只看 `ok` 字段或退出码**，不要用「终端没报错」当成功。返回 `partial` / `write_uncertain` / 登录失效 / 回查失败时，立即停止写流程。

## 六、结果体积控制与渲染契约

### renderMarkdown（CLI 算好话术）

`e10 api call` 与业务快捷命令的 `--json` envelope 可能带 `renderMarkdown` 字段
（目前覆盖流程列表 / 组织 / CRM 等常见列表接口）。**有 renderMarkdown 时必须原样输出该字段全文**，
不重拼表格、不增删字段、不改成自己的话术。没有时才按下面摘要规则自行组织。

### 大结果与分页

- 列表类先小页：`--size 10`（或 `--param pageSize=10`），需要更多再翻页，**不要一次拉全量**。
- 结构化明细较大时用 `--output <文件>` 落盘，回复里只给摘要 + 路径。
- 加 `--max-bytes <字节数>` 时，超大结果自动落盘，返回 `refId` + 摘要，不把长 JSON 塞进上下文。
- 回复用户时给**摘要与关键字段**，不要把原始 JSON 整段贴出来（除非用户明确要求原文）。
- 分页有预算；大结果不要靠反复翻页凑全量，除非用户明确要求。

## 七、高风险写操作

以下操作**必须**先向用户复述「对象 + 动作 + 影响」并取得明确同意，再执行一次：

- 流程：`workflow approve`、`workflow reject`、`workflow withdraw`、`api call workflow.delete`
- 表单/业务数据：`form.v2.create|update|delete`、`crm.v2.create|update|delete`、`mainline.v2.delete`、`api/task/v3/*`
- 任何 `e10 api call` 指向 `POST`/`DELETE` 且语义为提交、审批、删除、转办、委托的接口

### 强制两段式：prepare → apply

写操作由 CLI 机制强制，不靠文字约定。智能体必须按下面流程：

```bash
# 1) 预览（不发送真实请求）
e10 api prepare <operation> <入参> --json
# 返回 preview（目标对象、变更内容、脱敏请求）+ continuation + 有效期

# 2) 把 preview 复述给用户，等待明确确认

# 3) 确认后执行
e10 api apply <operation> <同样的入参> \
  --continuation <prepare返回的continuation> --yes --json
```

- `continuation` 由 CLI 用 HMAC 签名，绑定接口、入参指纹、baseUrl、profile、userId，有效期 5 分钟；
  **入参或上下文变化会被拒绝**，不得修改 / 解码 / 复用 / 手工构造。
- 直接 `e10 api call <写接口>` 会被拒绝（`confirmation_required`）；
  紧急绕过需显式 `--allow-direct-write`，仅限用户明确要求且你已说明风险。
- 快捷命令（如 `workflow approve`）保留给熟练用户；智能体优先用 prepare → apply。

执行后：

1. 只做**一次**只读回查确认（例如 `workflow detail`），不反复调用写接口。
2. 返回 `write_uncertain` / 超时 / 网络中断时**禁止重试写入**，改为只读核对并如实告知用户当前状态。
3. 批量操作先用只读接口算出条数，向用户报「范围 + 条数」，确认后再执行。
4. 不得在用户确认前自行补 `--yes`；不得把失败的写操作静默重跑。

## 八、文件与敏感数据

涉及附件、图片、本地文件、远程文件 URL 的操作（`doc upload`、`doc download`、`api call doc.upload`、`base64` 上传等）执行前必须说明：

> 文件内容会提交给 OA 系统处理，可能被上传至业务系统或解析服务，并进入当前模型上下文。

得到用户明确同意后再执行；用户只给了路径不等于同意上传。

## 九、超时与重试预算

命令执行必须有界；预算是**上限**不是必须等满，拿到确定结果即停止。

| 命令类别 | 单次超时 | 重试策略 |
| --- | --- | --- |
| `--version` / `doctor` / `auth status` | 60 秒 | 最多 1 次 |
| 只读查询（`api call` GET / 列表类 POST） | 120 秒 | 网络类错误最多 1 次 |
| 写入类（提交、退回、删除、同步） | 600 秒 | **禁止自动重试** |
| `auth login`（浏览器授权） | 300 秒 | 禁止重试，出现降级信号立即终止 |
| 安装与构建（npm install / build / link） | 1800 秒 | 禁止自动重试，失败即停止 |

超时后不要换地址、换认证方式反复试；先看 stderr 的 `type/subtype` 再决定。被外部超时掐断（退出码 124）视为失败，不得静默重跑。

## 十、Reference 强触发索引

命中任一触发条件时，执行下一步前读取对应 reference；命中多条按表中顺序读，同一 reference 只读一次。

| 触发条件 | 先读 |
| --- | --- |
| 命令不存在、PATH 问题、首次安装、版本落后、`npm link` | [`references/installation.md`](references/installation.md) |
| 登录、profile、会话、baseUrl、auth 文件、认证环境变量、未登录或登录失效 | [`references/auth-and-session.md`](references/auth-and-session.md) |
| 沙箱/CI/无 GUI 环境、登录类命令超时、出现浏览器回调降级信号 | [`references/non-interactive.md`](references/non-interactive.md) |
| 输出格式、退出码、脚本化调用、大结果渲染/分页控量 | [`references/output-contract.md`](references/output-contract.md) |
| 准备执行写入/删除/审批、遇到 `write_uncertain`、网络中断或回查失败 | [`references/safety.md`](references/safety.md) |
| errcode 含义、常见失败原因、无法连接 | [`references/troubleshooting.md`](references/troubleshooting.md) |
| 业务接口清单（报表、e-Builder、基础架构、云桥、国际化等） | `references/api-*.md` |

## 十一、安全规则

1. 禁止输出或索取 Cookie、ETEAMSID、业务 Token、access token、app key、app secret。
2. 禁止读取、列出、打印、复制或解析任何认证目录与认证文件来推断登录态。
3. 禁止绕过 `e10` 直接 `curl` / `fetch` / 浏览器自动化访问 E10 业务接口。
4. 写入、删除、导入、更新等高风险操作必须使用确认流程；用户未确认前不得提交。
5. 不能猜测 CLI 未暴露的内部字段、接口路径、ID 解析逻辑或回查语义。
6. 未登录或登录失效时走「四、授权」，不得在拿到域名前反复重试业务命令。
7. 附件上传与文件解析属于敏感数据处理，必须先取得用户明确确认。
8. 不写 agent 工具的工作日志；不读取与本任务无关的工作区引导 / 身份文件。

## 十二、通用纪律

1. **不要猜参数**：调用不确定的接口前先 `e10 api schema <id>`，字段名以它为准。
2. **不要自造接口**：只调用 `e10 api list` 里真实存在的 operation，不拼 HTTP、不改路径。
3. **不要吞错误**：接口报错要原样转述并说明「本次操作没有完成」。
4. **不要编造业务结果**：命令没返回的数据不补齐、不推测。
5. 用户是中文语境时全程中文，技术字段名保留原文。
