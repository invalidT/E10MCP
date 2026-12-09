# CLI 命令参考

> 所有命令前缀 `e10`。未安装全局命令时用 `node bin/e10.js`。

## 0. 全局参数（写在命令前后都生效）

| 参数 | 说明 |
| --- | --- |
| `--base-url <域名>` | **只给域名即可登录**：`e10 --base-url oa.example.com auth login`。协议省略时补 `https://`，环境名按域名自动派生，多套 OA 互不覆盖 |
| `--profile <名称>` | 显式指定环境（可选） |
| `--is-connector true` | 连接器模式：不自开浏览器，只输出授权地址并阻塞等待调用方打开页面 |
| `--agent_type <标识>` | 调用方标识（`workbuddy` 等），仅记录 |
| `--json` | 输出 JSON（脚本/宿主解析用） |
| `--help` / `--version` | 帮助 / 版本 |

连接器（`ai.workbuddy/cli.json`）里的授权命令是：

```bash
e10 --is-connector true auth login --agent_type workbuddy
```

它会在 stdout 输出一行 `http://127.0.0.1:<port>/login?...`，宿主打开后页面立刻跳转 OA 授权页；
登录完成 CLI 退出 0，宿主按 `statusMatchJson: { "loggedIn": "true" }` 判断连接状态。

如果连接器只服务某一套 OA，可把 `authUrlDomain` 写成该 OA 域名，并设置同名环境变量
`E10_AUTH_URL_DOMAIN=<该域名>`，CLI 就会直接输出 OA 的 `/oauth2/authorize` 地址，不经过本地中转页。

## 1. 配置 `e10 config`

| 命令 | 说明 |
| --- | --- |
| `e10 config init --base-url <url> [--app-key ...] [--app-secret ...] [--corpid ...] [--userid ...] [--system e10\|e9] [--auth-mode ...] [--profile 名称]` | 创建/覆盖 profile（E10 默认 oauth2；E9 传 `--appid --spk --userid`） |
| `e10 config set --userid 1001` / `e10 config set corpid=xxx` | 修改单项配置，支持 `key=value` |
| `e10 config show [--reveal] [--json]` | 查看当前 profile（默认脱敏） |
| `e10 config list` | 列出所有 profile |
| `e10 config use <名称>` | 切换默认 profile |
| `e10 config remove <名称> --yes` | 删除 profile 与其令牌 |
| `e10 config encrypt --type aes --key 16位 --mode ecb\|cbc\|cfb [--iv ...]` | 配置 AES 数据加密 |
| `e10 config encrypt --type rsa --public-key @pub.pem --private-key @pri.pem` | 配置 RSA 数据加密 |
| `e10 config encrypt --type none` | 关闭加密 |
| `e10 config path` | 显示配置/令牌存放路径 |

配置项与字段对应：

| 字段 | 含义 | 适用 |
| --- | --- | --- |
| `baseUrl` | OA 访问地址（不带 `/api`） | 全部 |
| `system` | `e10` / `e9` | 全部 |
| `authMode` | `oauth2` / `noauth` / `basic` / `normal` / `appid` | 全部 |
| `corpid` / `appKey` / `appSecret` | E10 OAuth2 凭据 | E10 |
| `accessToken` | 无认证永久令牌 | E10 |
| `accessName` / `accessPwd` / `secretKey` / `pwdHash` | Basic / 普通认证 | E10 |
| `userId` | 默认操作人（业务接口的 `userid`） | 全部 |
| `e9.appid` / `e9.spk` / `e9.userId` | E9 凭据 | E9 |
| `encrypt` | `{type, mode, key, iv, publicKey, privateKey}` | 可选 |

## 2. 授权 `e10 auth`

| 命令 | 说明 |
| --- | --- |
| `e10 --base-url <域名> auth login` | **推荐**：只给域名，自动识别 E9/E10 → 打开对应系统的授权页 → 会话（令牌+身份）自动保存 |
| `e10 auth login` | 打开**应用授权页**（域名已记住时用） |
| `e10 auth login --force` | 忽略现有会话，强制重新授权 |
| `e10 auth login --is-connector true` | 连接器模式：输出授权地址后阻塞等待（由宿主打开页面） |
| `e10 auth login --account <账号> --password <密码>` | 无浏览器的账号登录（E10 / E9 均可） |
| `e10 auth login --direct` | 仅用应用凭据换令牌（CI / 服务端），不产生人员身份 |
| `e10 auth serve [--port 17680] [--host 127.0.0.1] [--open]` | 启动授权网关（常驻，多终端共享） |
| `e10 auth status [--check] [--json]` | 登录状态、登录方式、身份候选；`--check` 额外调用一次真实接口 |
| `e10 auth identity` | 列出该会话下的全部身份（`*` 为当前身份） |
| `e10 auth identity use <序号\|账号\|userid>` | 切换当前操作身份 |
| `e10 auth identity remove <序号\|账号\|userid>` | 移除某个身份 |
| `e10 auth token [--code <code>] [--force] [--reveal] [--json]` | 获取令牌（自动刷新） |
| `e10 auth refresh` | 强制刷新 |
| `e10 auth set-token --token <值> [--expires-in 7200] [--refresh-token ...]` | 手工写入令牌（保留已有身份） |
| `e10 auth logout [--all]` | 清除会话（`--all` 清全部 profile） |
| `e10 auth code [--state xxx]` | 仅获取 OAuth2 code（调试） |

**多身份规则**：会话里只解析出一个身份时自动选中；解析出多个时不猜，
调用需要 `userid` 的接口会返回 `auth/ambiguous_identity` 并列出候选，
用 `e10 auth identity use <序号>` 选定，或在单次调用上加 `--as <账号|userid>`。

## 3. 接口 `e10 api`

| 命令 | 说明 |
| --- | --- |
| `e10 api list [--group <分组>] [--search <关键词>] [--limit 80] [--json]` | 检索 operation |
| `e10 api groups` | 分组统计 |
| `e10 api schema <id> [--json]` | 查看方法、路径、参数表、备注 |
| `e10 api call <id> [--input-json '<json>'] [--input <file>] [--param k=v] [--query k=v] [--as 身份] [--auth-in query\|header] [--dry-run] [--output <file>] [--file field=@path] [--json]` | 调用接口（写接口需走 prepare → apply） |
| `e10 api prepare <id> <入参> [--ttl 300] [--json]` | 写操作预览：返回 preview + continuation，不发送请求 |
| `e10 api apply <id> <入参> --continuation <token> --yes [--json]` | 写操作确认执行：校验 continuation 后发送 |

`api call` 细节：

- `--param` 可重复，自动识别数字/布尔/JSON，支持 `a.b.c` 嵌套键；
- 路径参数（如 `doc.download` 的 `{fileId}`）从入参中取，缺失会报 `path_param_missing`（退出码 2）；
- CLI 自动注入认证参数，并从 profile 补 `userid`；
- `--dry-run` 打印实际请求（URL 中的敏感参数已脱敏），不发请求；
- `--file 字段名=@路径` 走 multipart 上传；
- `--output` 把 `data` 落盘。

接口定位支持四种写法：`id`（`workflow.todo`）、路径（`/api/workflow/...`）、中文标题（`待办流程列表`）、模糊关键词（歧义时会列出候选）。

`api prepare` / `api apply` 细节：

- 写操作（按 id / 标题里的动作词判定，不按 HTTP 方法）必须走两段式：
  `prepare` 生成 preview 与 continuation → 用户确认 → `apply` 带 continuation 和 `--yes` 执行。
- `continuation` 是 HMAC 签名串，绑定接口、入参指纹、baseUrl、profile、userId，默认 5 分钟有效（`--ttl` 可改）；
  入参或上下文变化会报 `continuation_mismatch` 并拒绝执行。
- `prepare` 内部走 dry-run，返回脱敏后的请求预览；**不发真实请求**。
- 签名密钥保存在本机 `~/.e10-mcp/.confirm.key`（0600），重启后仍可校验。
- 直接 `api call` 写接口报 `confirmation_required`（退出码 2）；
  明确需要绕过时加 `--allow-direct-write`，仅限用户要求且已知风险。

## 4. 业务快捷命令

| 命令 | 说明 | 关键参数 |
| --- | --- | --- |
| `e10 org depts` | 部门列表 | `--dept <id>`、`--status` |
| `e10 org tree` | 组织树（含分部） | — |
| `e10 org users --dept <id>` | 部门成员 | `--child 0\|1`、`--status normal\|ALL` |
| `e10 org search-user --name 张三` | 按姓名/工号搜人 | `--job-num`、`--account` |
| `e10 org user <userid>` | 人员详情 | — |
| `e10 workflow todo` | 待办 | `--name`、`--page`、`--size` |
| `e10 workflow done` / `mine` | 已办 / 我发起 | 同上 |
| `e10 workflow todo-count` / `done-count` / `mine-count` | 数量统计 | — |
| `e10 workflow detail <requestId>` | 流程流转数据 | — |
| `e10 workflow log <requestId>` | 签字意见 | — |
| `e10 workflow approve <requestId>` | 同意 | `--remark`、`--node-id` |
| `e10 workflow reject <requestId>` | 退回 | `--remark`（必填）、`--to-type`、`--to-node` |
| `e10 workflow withdraw <requestId>` | 撤回 | `--remark` |
| `e10 workflow defs` | 流程定义 | `--name`、`--type`、`--status` |
| `e10 form categories` | 表单分类 | — |
| `e10 form fields --form-id <id>` | 表单字段 | — |
| `e10 form data --form-id <id>` | 表单数据 | `--page`、`--size` |
| `e10 crm customers --keyword 泛微` | 搜索客户 | `--page`、`--size` |
| `e10 crm contacts --keyword 张三` | 搜索联系人 | — |
| `e10 crm opportunity --id <id>` | 商机详情 | — |
| `e10 project mine` | 我的项目 | — |
| `e10 attend balance` | 假期余额 | — |
| `e10 doc list --folder <id>` | 目录文档 | `--param current=1` |
| `e10 doc download --file-id <id> [--save 路径]` | 下载文件 | — |
| `e10 doc upload --file @D:/a.docx` | 上传文件 | `--param folderId=` |
| `e10 commands` | 列出全部快捷命令 | — |

所有快捷命令都支持 `--param` 追加参数、`--json` 输出完整信封、`--profile` 指定环境。

## 5. 业务语义记忆 `e10 memory`

按 profile 隔离，存业务别名、字段含义等语义，**不存任何凭据**。文件在 `~/.e10-mcp/memory/<profile>.json`（0600）。

| 命令 | 说明 |
| --- | --- |
| `e10 memory get [--json]` | 读当前记忆：OA 版本、身份、业务别名、字段语义 |
| `e10 memory set <key> <value> --kind alias\|field\|version\|note [--json]` | 手工写一条记忆 |
| `e10 memory extract --msg-list '<json>' [--json]` | 从对话消息列表抽取语义事实并保存 |

`extract` 用本地规则识别三种高置信模式：
- 业务别名「X」= 工作流「Y」，workflowId=123
- 字段 `xxx` 的含义是 `yyy`
- 选项字段 `xxx` 的选项值 `yyy` 表示 `zzz`

业务 skill 在新一轮对话开始时 `memory get`，任务结束若有新语义则 `memory extract`，实现"越用越懂客户 OA"。

## 6. 环境包 `e10 envpack`

按**真实 E10 系统**沉淀能力、版本化下发。设计见 `docs/ENV-PACK.md`，接口契约见
`skills/e10-connect/references/endpoints.md`。存储载体是一个专用 eBuilder 空应用 + 一张数据表。

| 命令 | 说明 |
| --- | --- |
| `e10 envpack init --app-id <A> --obj-id <O> --form-id <F> --field-version <V> --field-data <D> [--layout-id L] [--tenant-key T] [--userid U]` | 配置仓库坐标（一次性；ID 从表单设计器/表单管理页获取，见 endpoints.md）。userid 为管理员用户 ID，sync 读取数据时必填 |
| `e10 envpack set-session --eteamsid <值>` | 管理员保存门户会话到本地 `~/.e10-mcp/envpack/<profile>.session.json`（0600，不回显明文、不进包）。供 `publish` 使用；也可每次用 `--eteamsid` 临时传入 |
| `e10 envpack distill [--userid U]` | **全自动采集**：用已保存的门户会话抓取可建流程、应用菜单、系统版本、授权模块，结果写 `packs/<profile>/distill.json`。无需 wfpCode、无需客户准备文件 |
| `e10 envpack build [--version v] [--include key=path] [--workflows <json>] [--oa-version v]` | 生成 pack JSON（含版本号、sha256、内嵌任意文本文件内容），落地 `packs/<profile>/` |
| `e10 envpack publish [--file <pack.json>]` | 把 pack 写入 E10 仓库表（form/core/saveFormData），版本 +1 |
| `e10 envpack sync [--version v] [--userid U]` | 从仓库读取最新 pack，校验并落地为本地 `current.json`（同样走门户会话：`--eteamsid` 或 set-session 保存的值） |
| `e10 envpack verify` | 校验本地当前包完整性（sha256） |
| `e10 envpack info` | 查看仓库配置与本地包状态 |

**版本闸门**：配置仓库后，所有 `api call|prepare|apply` 与业务快捷命令（org/workflow/form 等）
调用前会检查本地包：未 `sync` 或包缺失则拒绝（`pack_stale`），必须先下发。
**未配置仓库的用户不受影响**（不启用环境包即可照常使用）。`--skip-pack-gate` 仅调试用，生产勿用。
**红线**：`build` 会扫描包内是否含凭据（access_token/app_secret/eteamsid 等赋值），命中即拒绝生成。
`--include key=path` 可纳入 CLI、py、doc、markdown 等任意文本文件；二进制大文件暂不支持（用文本/JSON 表达）。

典型流程（管理员）：
```bash
e10 envpack init --app-id 1346516513991978721 --obj-id 1346517915685732354 \
  --form-id 1346517915685732357 --field-version 1346517988742119441 \
  --field-data 1346517988742119442 --tenant-key tqrw3isc07
e10 envpack distill --json                          # 自动采集：流程/菜单/版本/授权模块
e10 envpack build --include workflow-skill=skills/e10-workflow/SKILL.md --json
e10 envpack publish --json                          # 自动纳入 distill.json，客户零操作
```
使用者：`e10 envpack sync` 后即可调用；每次管理员发布新版本后必须重新 sync。

## 7. 门户会话通道 `e10 portal`（普通用户，无需 app 凭据）

开放平台接口（`e10 api`）必须 corpid/app_key；但**普通用户往往没有这些凭据**。
`portal` 走浏览器登录态（ETEAMSID）直接调用新版 E10 的 `/api/*` 门户接口，无需应用凭据。

| 命令 | 说明 |
| --- | --- |
| `e10 portal call <path> [--method POST] [--body '<json>'] [--ebbusinessid id] [--header k=v]` | 直接调用门户接口，返回 `{ok,status,path,data}` |
| `e10 portal create-workflow --workflow-id <id> --userid <id> [--request-name 标题] [--form-data '<json>'] [--action draft\|submit] [--yes]` | 创建流程。默认预览（返回 request 与 nextSteps，不发送）；`--yes` 才真实创建，`draft`=草稿、`submit`=直接提交 |
| `e10 portal submit-workflow --request-id <id> --userid <id> [--form-data '<json>'] [--remark 意见] [--yes]` | 补表单内容并提交流转。默认预览；`--yes` 才真实提交 |

| `e10 portal apply-workflow --workflow-id <id> --userid <id> --form-data '<json>' [--request-name 标题] [--form-id id] [--layout-id id] [--yes]` | **一步到位发起并提交**（真机验证通过）。默认预览；`--yes` 才真实发起 |

会话来源：`--eteamsid` > `envpack set-session` 保存的值 > profile.eteamsid。**ETEAMSID 永不回显、不进日志**。
MCP 对应工具 `e10_portal_create_workflow`（建草稿）、`e10_portal_submit_workflow`（补内容流转）、
`e10_portal_apply_workflow`（一步到位发起并提交，`confirm=true` 才真实执行）。

**推荐 `apply-workflow`（一步到位）**：真机抓包验证，E10 前端真实发起流程走的是
`loadBaseParam?isCreate=1`（预建 requestId + 返回 authStr/authSignatureStr/fixedNodeId）
→ `form/core/saveFormData`（dataDetails 格式，dataStatus=submit）→ `flow/create`（提交，
返回 `status:true` / `SUCCESS_RELOAD_CURRENT_PAGE` 即成功）。`apply-workflow` 封住了这条链路。
`formData` 键为字段 id：文本/日期字段填字符串；浏览/选项字段填 `{"optionId":"..","content":".."}`。
请假申请已知参数：formId `1029982704398671874`、layoutId `1029982704398671936`、
请假类型字段 `1029983039406120963`（事假 optionId `4028054668827107257`）、
请假时间起 `1029983365806858251` / 止 `1029983365806858252`。

**旧两段式（create + submit-workflow）保留但注意**：`doCreateRequest` 只建空壳草稿（停在
START 节点）；`submitRequest` 只做必填校验阻断（errcode 1200306 → `NEEDS_INPUT`），
并不真正流转。要真发起请用 `apply-workflow`，不要只报"创建成功"。

实测：普通用户刘君（userid `1277502992555188226`）通过 MCP `apply-workflow` 一步发起
"请假申请"（事假 + 指定日期）成功，requestId `1346918339781705729`，返回
`CREATED_SUBMITTED` / `SUCCESS_RELOAD_CURRENT_PAGE`，表单内容校验完整。
全程未使用任何 app 凭据。

## 8. 其它

| 命令 | 说明 |
| --- | --- |
| `e10 doctor [--check]` | 环境自检（Node、目录、配置、凭据、网关） |
| `e10 mcp` | 以 MCP Server（stdio）运行 |
| `e10 help` / `e10 --version` | 帮助 / 版本（含接口目录版本与数量） |

## 9. 退出码

| 码 | type | 含义 |
| --- | --- | --- |
| 0 | — | 成功 |
| 1 | unknown | 未捕获异常（`E10_DEBUG=1` 看堆栈） |
| 2 | usage | 参数/接口定位/路径参数问题 |
| 3 | config | profile 缺失、凭据不全 |
| 4 | auth | 未登录、令牌失效、code 无效、IP 白名单 |
| 5 | api | 开放平台返回 errcode≠0 |
| 6 | network | 连接/超时/证书 |

## 10. 环境变量

| 变量 | 作用 |
| --- | --- |
| `E10_MCP_HOME` | 配置目录（默认 `~/.e10-mcp`） |
| `E10_PROFILE` | 默认 profile |
| `E10_BASE_URL` / `E10_CORPID` / `E10_APP_KEY` / `E10_APP_SECRET` / `E10_USER_ID` | 覆盖 profile 连接信息 |
| `E10_TIMEOUT_MS` | 请求超时，默认 30000 |
| `E10_GATEWAY` / `E10_GATEWAY_PORT` | 授权网关地址/端口 |
| `E10_JSON_ERRORS=1` | 错误也输出 JSON |
| `E10_DEBUG=1` / `E10_VERBOSE=1` | 调试堆栈 / 打印实际调用 |
| `NODE_EXTRA_CA_CERTS` | 自签证书 CA |
