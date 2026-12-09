# E10_MCP · 私有化泛微 E10 开放平台连接器

把泛微 E10 开放平台的 406 个接口，变成**一个 CLI + 一套 Skills + 一个授权网关 + 一个 MCP 服务**，让智能体用自然语言完成查组织、审流程、填表单、管客户、看考勤、传文档、约会议。

> **产品定位**：面向**私有化部署的 E10**，以 WorkBuddy 连接器插件形态分发。客户只需给 OA 地址、在浏览器输入账号密码，其余凭据与令牌由 `e10-connect` 自动获取，全程不索要应用凭据。
> **关于 E9**：底层仍保留 E9 兼容代码与 28 项端到端测试，但产品路线不再扩展 E9；新功能只考虑 E10。
> 改造路线见 [`docs/REFACTOR-PLAN.md`](docs/REFACTOR-PLAN.md)。

```
┌──────────────────────────────────────────────────────────────────────┐
│  智能体宿主（WorkBuddy / Claude Desktop / 自研 Agent）                 │
│     │ Skills（自然语言 → 命令）        │ MCP（stdio JSON-RPC）         │
│     └──────────────┬──────────────────┘                              │
│                    ▼                                                 │
│            e10 CLI（零依赖 Node ≥18）                                 │
│   配置 profile │ 认证注入 │ 参数校验 │ 加解密 │ 结果归一 │ 错误分类     │
│                    │                    ▲                            │
│                    ▼                    │                            │
│      ┌──────────────────────┐   ┌───────┴──────────┐                 │
│      │ 授权网关 e10 auth serve│   │ 接口目录 catalog │                 │
│      │ 页面 + OAuth2 接口     │   │ 406 operations   │                 │
│      └──────────┬───────────┘   └──────────────────┘                 │
└─────────────────┼────────────────────────────────────────────────────┘
                  ▼
       泛微 OA：E10 开放平台（OAuth2 / 无认证 / Basic / 普通认证）
                E9  开放平台（appid + RSA 签名）
```

## 一、能力范围

| 领域 | 典型能力 | 接口数 |
| --- | --- | --- |
| 组织架构 | 部门分部树、部门成员、按姓名/工号搜人、人员同步 | 31 |
| 工作流程 | 待办/已办/我发起、详情与签字意见、同意退回撤回、发起流程 | 105 |
| 业务表单 | 表单分类/字段、数据增删改查、增量同步 | 22 |
| CRM | 客户、联系人、线索、商机、订单回款、产品、资金 | 48 |
| 项目任务 | 项目与计划任务、任务增改、工时填报 | 27 |
| 考勤 | 打卡、假期余额、请假/加班/迟到明细、汇总 | 23 |
| 知识文档 | 目录、文档详情、上传下载、版本日志、共享 | 57 |
| 会议日程 | 会议室占用、建会改会、日程增删改 | 23 |
| 消息通知 | 应用消息、公告、内部邮件、关注列表 | 10 |
| 其它 | e-Builder、公文交换、云桥、国际化、基础架构、报表 | 60 |

> 完整清单见 [`catalog/INDEX.md`](catalog/INDEX.md)，或 `e10 api list --group <分组>`。

## 二、快速开始

```bash
cd <项目目录>

# 1) 安装 CLI（离线可用，无第三方依赖）
npm link                      # 或：npm install -g .
e10 --version                 # → e10-mcp 2.0.0（接口目录 10.0.2501.01，406 个接口）

# 2) 一键连接：只给地址，浏览器里输账号密码
#    凭据由 skill 从登录后的页面自动获取，无需 corpid / app_key / app_secret
e10 --base-url oa.example.com auth login

# 3) 验证
e10 auth status --check

# 4) 只读查询
e10 workflow todo --size 10
e10 org search-user --name 张三
e10 api call workflow.detail --param requestId=847719101440745472

# 5) 写操作：两段式确认（不直接 api call）
e10 api prepare workflow.approve --param requestId=123 --json
e10 api apply workflow.approve --param requestId=123 \
  --continuation <上一步返回的token> --yes --json
```

不想装全局命令时，可用 `node bin/e10.js ...` 等价调用。

`--base-url` 是唯一的必填项：协议省略会自动补 `https://`。
**产品面向私有化 E10，一键连接细节见 `skills/e10-connect/SKILL.md`**。
会话（令牌 + 身份）写入 `~/.e10-mcp`，之后终端、智能体、MCP 客户端复用同一份会话。
业务语义记忆在 `~/.e10-mcp/memory/`（按 profile 隔离，不含凭据）。

### 在 WorkBuddy 里点「连接」

`ai.workbuddy/cli.json` 已按连接器协议配置：

```json
"auth": { "win32": "e10.cmd --is-connector true auth login --agent_type workbuddy" },
"authUrlDomain": "127.0.0.1",
"authWaitForExit": true,
"authSuppressBrowser": true
```

点击连接 → CLI 输出本地授权地址 → 宿主打开页面 → 页面**立即跳转 OA 授权页** →
用户在 OA 登录并同意 → 会话落库 → CLI 退出 0 → 宿主显示已连接。
首次若该 OA 还没登记应用凭据，页面会多一屏让管理员填一次；普通用户不会再看到。

> 若连接器只服务某一套 OA，可把 `authUrlDomain` 写成该 OA 域名并设置同名 `E10_AUTH_URL_DOMAIN`，
> CLI 会直接输出 OA 授权页地址（连本地中转页都不经过）。详见 [`docs/AUTH.md`](docs/AUTH.md)。

### 一个账号多个身份时

登录后如果解析出多个人员档案，会明确提示候选，调用前选一次即可：

```bash
e10 auth identity                    # 列出身份（* 为当前身份）
e10 auth identity use 2              # 按序号切换
e10 workflow todo --as zhangsan      # 单次指定，不改变默认身份
```

### 无人值守 / CI（参数直连）

```bash
# E10：保存应用凭据后直接换应用令牌，不打开浏览器
e10 config init --base-url https://oa.example.com \
  --corpid <corpid> --app-key <app_key> --app-secret <app_secret>
e10 auth login --direct

# E9
e10 config init --system e9 --base-url https://oa9.example.com \
  --appid <appid> --spk @./public.pem --userid <人员ID>
e10 auth login --direct
```

也可以用账号密码登录（无需浏览器）：`e10 auth login --account <账号> --password <密码>`。

### E10 两种 OAuth2 协议（重要）

E10 有两种获取令牌的方式，用 profile 的 `oauthProtocol` 区分（默认 `open`，保持兼容）：

| 协议 | `oauthProtocol` | 授权端点 | 换票端点 | 凭证字段 | 令牌 | 用户信息 |
|---|---|---|---|---|---|---|
| 泛微开放平台 | `open`（默认） | `/oauth2/authorize?corpid=...` | `/oauth2/access_token`（app_key/app_secret） | corpid + app_key + app_secret | `accessToken` | `/oauth2/getUserInfo` |
| E10 集成中心原生 OAuth2 | `native` | `/papi/sso/oauth2.0/authorize?client_id=...` | `/papi/sso/oauth2.0/accessToken`（client_id/client_secret） | app_key（=client_id）+ app_secret（=client_secret），**不需要 corpid** | `access_token`（TGT-xxx 不透明串） | `/papi/sso/oauth2.0/profile` |

原生模式配置示例：

```bash
# client_id / client_secret 在 E10「集成中心 → 认证协议管理 → 认证应用管理」中获取
e10 config init --base-url https://oa.example.com --profile default \
  --oauth-protocol native \
  --app-key <client_id> --app-secret <client_secret>
e10 auth login          # 浏览器授权页 → 回调换票 → profile 识别当前用户
```

- 原生授权码模式**不返回 refresh_token**（仅 password 模式有），令牌 7200 秒过期后重新授权。
- 服务端直连可用 password 模式：`--oauth-protocol native` 时额外配 `--username/--password`，`e10 auth login --direct` 会自动走 `grant_type=password`。
- WorkBuddy 连接器接入时用环境变量 `E10_OAUTH_PROTOCOL=native`，并复用 `E10_APP_KEY`/`E10_APP_SECRET` 作为 client_id/client_secret。
- **回调地址白名单**：授权请求里的 `redirect_uri`（如 `http://127.0.0.1:17680/oauth/callback`）必须在 E10 认证应用的回调白名单中注册，否则换票报 `1005 参数 redirect_uri 未注册`。

## 三、目录结构

```text
E10_MCP/
├── bin/
│   ├── e10.js                 CLI 入口
│   └── e10-mcp.js             MCP Server 入口（stdio）
├── src/
│   ├── cli.js                 命令分发与帮助
│   ├── globalflags.js         全局参数：--base-url / --is-connector / 环境派生
│   ├── config.js              profile / 令牌存储（0600）
│   ├── crypto.js              AES / RSA / MD5 / SHA1
│   ├── http.js                fetch 封装（超时、multipart、错误归一）
│   ├── catalog.js             operation 解析（id / 别名 / 路径 / 标题）
│   ├── client/
│   │   ├── index.js           统一调用客户端（认证注入、身份注入、加密、重试）
│   │   ├── e10auth.js         E10 四种应用认证 + code 换令牌 + 刷新
│   │   ├── e9auth.js          E9 appid + RSA 签名
│   │   ├── e10login.js        E10 人员登录（授权页 / checkAccount + get_logintoken）
│   │   ├── e9login.js         E9 人员登录（登录校验 + 会话 Cookie）
│   │   ├── identity.js        身份模型（多账号归一、歧义提示、--as）
│   │   ├── session.js         会话落库（令牌 + 登录方式 + 身份候选）
│   │   └── gateway.js         授权网关客户端
│   ├── authserver/
│   │   ├── server.js          授权网关 HTTP 服务（登录页 + 回调 + 接口）
│   │   ├── store.js           网关侧 code / token
│   │   └── web/
│   │       ├── login.html     应用授权登录页（自动识别系统 → 授权 → 选身份）
│   │       └── authorize.html 高级配置页（手工填凭据 / 第三方对接）
│   ├── commands/              config / auth / api / 业务快捷命令 / doctor
│   └── mcp/server.js          MCP 工具实现
├── catalog/
│   ├── catalog.json           406 个 operation（方法/路径/参数/必填）
│   └── INDEX.md               人读版接口索引
├── skills/                    11 个技能（SKILL.md + references）
├── docs/
│   ├── AUTH.md                授权机制与网关接口详解
│   └── CLI.md                 命令与参数全集
├── tools/
│   ├── build-catalog.mjs      从官方 Markdown 生成 catalog
│   ├── build-skills.mjs       从 catalog 生成技能接口速查表
│   └── validate.mjs           技能/接口/命令一致性校验
├── test/
│   ├── mock-oa.mjs            本地 Mock OA（E10 + E9）
│   └── smoke.mjs              28 项端到端联调
└── ai.workbuddy/cli.json      连接器清单（安装 / 授权 / 状态）
```

## 四、CLI 速查

```bash
# 配置
e10 config init|set|show|list|use|remove|encrypt|path

# 授权
e10 --base-url oa.example.com auth login  # 只给域名：直达对应系统的授权页 → 会话保存
e10 auth login                        # 域名已记住时
e10 auth login --is-connector true    # 连接器模式：输出授权地址并等待宿主打开
e10 auth login --account u --password p   # 无浏览器账号登录
e10 auth login --direct               # 仅换应用令牌（CI）
e10 auth status|identity|token|refresh|set-token|logout|code
e10 auth identity use <序号|账号|userid>

# 接口
e10 api list --group workflow --search 待办
e10 api schema workflow.todo
e10 api call workflow.todo --input-json '{"pageNo":1,"pageSize":10,"mergeShow":true}'
e10 api call workflow.approve --param requestId=123 --param remark=同意 --as zhangsan

# 业务快捷命令
e10 org depts|tree|users|search-user|user
e10 workflow todo|done|mine|detail|log|approve|reject|withdraw|defs
e10 form categories|fields|data
e10 crm customers|contacts|opportunity
e10 project mine
e10 attend balance
e10 doc list|download|upload

# 其它
e10 doctor        环境自检
e10 commands      列出全部快捷命令
e10 mcp           以 MCP 方式运行
```

完整参数见 [`docs/CLI.md`](docs/CLI.md)。

## 五、授权网关（页面 + 接口）

```bash
e10 auth serve --port 17680 --open
```

- **应用授权登录页**：<http://127.0.0.1:17680/login>（自动识别 E9/E10，直达 OA 授权页，多身份选择）
- 高级配置页：<http://127.0.0.1:17680/authorize>（手工填应用凭据，部署与排障用）
- 登录接口：`/api/login/prepare`、`/api/login/profile`（补录应用凭据）、`/api/login/account`、`/api/login/identity`、`/api/login/session`、`/oauth/callback`
- 第三方对接：`/oauth/authorize?client_id=&redirect_uri=&state=`、`POST /oauth/token`（一次性 code，5 分钟）
- 其它：`/healthz`、`/api/env/detect`、`/api/auth/status`、`/api/auth/refresh`、`/api/profiles`

设计要点：

1. 默认只监听 `127.0.0.1`，凭据只在本机流转；
2. 只有**回环地址**请求 `/oauth/token` 时才会返回凭据，远程调用者拿不到 secret；
3. `e10 auth login` 会自动拉起临时网关，登录完成后关闭，无需常驻；
4. 登录页默认**只问一个域名**；仅当该 OA 还没登记应用凭据时，多出一屏让管理员填一次（app_key / app_secret / corpid）；
5. 会话直接写 CLI 的配置目录，浏览器里登录完，终端与对话里的智能体立刻可用。

协议细节与接入示例见 [`docs/AUTH.md`](docs/AUTH.md)、[`skills/e10-auth/references/gateway.md`](skills/e10-auth/references/gateway.md)。

## 六、Skills

| 技能 | 覆盖 |
| --- | --- |
| `e10-connect` | **一键连接（默认授权入口）**：只给地址 → 浏览器输账号密码 → 自动探测系统、抓取凭据、换令牌、验证，全程不索要应用凭据 |
| `e10-shared` | 底座规则：连接器判据、CLI 独占凭证、安装检查、输出契约、高风险写确认、安全红线、Reference 路由 |
| `e10-auth` | E10 授权、令牌、多环境、排障 |
| `e10-org` | 部门、人员、岗位、同步 |
| `e10-workflow` | 待办/已办、详情、审批操作、发起流程 |
| `e10-form` | 业务表单读写与增量同步 |
| `e10-crm` | 客户、联系人、商机、订单回款 |
| `e10-project` | 项目、任务、工时 |
| `e10-attend` | 打卡、假期、考勤明细 |
| `e10-doc` | 知识文档、上传下载 |
| `e10-message` | 消息、公告、邮件 |
| `e10-meeting` | 会议室、会议、日程 |

安装到本地技能目录：

```bash
node install.mjs                 # → ~/.workbuddy/skills
node install.mjs --target <dir>  # 指定目录
node install.mjs --force         # 覆盖更新
```

技能里的接口速查表由 `npm run skills` 从 catalog 生成，**接口 id 与官方文档、CLI 三者始终一致**。

## 七、MCP 接入

```json
{
  "mcpServers": {
    "e10": {
      "command": "node",
      "args": ["<项目目录>/bin/e10-mcp.js"]
    }
  }
}
```

工具：`e10_auth_status`、`e10_config_list`、`e10_api_search`、`e10_api_schema`、`e10_api_call`，
以及环境包四件套：`e10_envpack_status`、`e10_envpack_distill`（管理员自动采集真实环境能力）、
`e10_envpack_publish`（发布到 E10 仓库）、`e10_envpack_sync`（使用者下发）。
另有门户会话工具（普通用户即可，**无需 app 凭据**）：`e10_portal_create_workflow`（建草稿）、
`e10_portal_submit_workflow`（补内容并流转）、`e10_portal_apply_workflow`（**一步到位发起并提交**，真机验证通过）。
三者默认只预览，传 `confirm=true` 才真实执行。发起带表单内容的流程用 `e10_portal_apply_workflow`：
`formData` 键为字段 id，浏览/选项类字段值用 `{"optionId":"...","content":"..."}`。
示例（请假申请）：`workflowId=1029982704398671947`，
`{"1029983039406120963":{"optionId":"4028054668827107257","content":"事假"},"1029983365806858251":"2026-12-21 09:00","1029983365806858252":"2026-12-21 18:00"}`。

授权先执行一次 `e10 auth login`，MCP 复用同一份 `~/.e10-mcp` 配置。
**版本闸门**：配置环境包仓库后，`e10_api_call` 在未 sync 时会拒绝调用（`pack_stale`），
确保智能体用的永远是当前系统的真实能力。

## 八、测试与校验

```bash
npm test              # 28 项端到端；node test/smoke-native.mjs 另测原生 OAuth2 5 项：应用授权登录、多身份选择、E10 OAuth2、E9 RSA、令牌失效重试、网关、MCP
node tools/validate.mjs   # 技能 ↔ 接口 ↔ 命令 一致性（406 接口 / 49 文档）
```

`npm test` 会启动本地 Mock OA（`test/mock-oa.mjs`），不触碰真实环境。

## 九、维护

```bash
# 官方文档升级后重新生成接口目录
node tools/build-catalog.mjs --doc "D:/公司文件/开放平台文档/开放平台接口文档汇总_<新版本>.md"
node tools/build-skills.mjs        # 同步技能里的接口速查表
node tools/validate.mjs
```

新增常用接口的语义别名：编辑 `tools/build-catalog.mjs` 里的 `ALIASES` 后重新生成。

## 十、安全约定

1. 令牌、`app_secret`、E9 公钥只存在 `~/.e10-mcp`（目录 0700、文件 0600），不进入代码与日志；
2. CLI 不打印明文令牌（`--reveal` 需显式指定，仅用于本机调试）；
3. 写操作（审批、退回、删除、同步、发消息、建会）必须先向用户复述对象与影响；
4. 上传下载前提示文件可能被 OA 与模型处理；
5. 授权网关默认回环绑定，跨机部署需自行加反向代理与鉴权。

## 十一、环境要求

- Node.js ≥ 18（使用内置 `fetch` / `FormData`，无第三方依赖）
- 支持 Windows / macOS / Linux
- 内网自签证书：`NODE_EXTRA_CA_CERTS=/path/ca.pem`
