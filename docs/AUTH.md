# 授权与认证机制

本文说明 E9 / E10 两代系统的认证差异、**面向人的应用授权登录**、多账号身份模型、授权网关的接口与安全边界。

核心原则：**授权交给 OA，不交给使用者填表**。
用户只需要在 OA 自己的登录/授权页面完成一次登录，本套件负责把会话（令牌 + 身份）保存到本机，
之后所有接口调用自动携带授权信息；当一个人有多个账号/身份时，再让用户做一次「选谁」的选择。

## 零、在 WorkBuddy 等客户端里：点一下就登录

`ai.workbuddy/cli.json` 按连接器协议声明：

```json
{
  "auth": {
    "win32": "e10.cmd --is-connector true auth login --agent_type workbuddy"
  },
  "authUrlDomain": "127.0.0.1",
  "authWaitForExit": true,
  "authSuppressBrowser": true
}
```

宿主（WorkBuddy）从 CLI 输出里认出 `127.0.0.1` 的授权地址后，自己打开内嵌页面，并等 CLI 退出：

```text
点击「连接」
  → CLI 输出 http://127.0.0.1:17680/login?profile=default&baseUrl=https://oa.example.com&auto=1
  → 宿主打开这个地址
  → 页面立刻 302 到 https://oa.example.com/oauth2/authorize
    （用户看到的第一屏就是 OA 自己的登录/授权页）
  → 用户在 OA 登录并同意 → 回调网关 → 会话落库
  → CLI 退出 0 → 宿主显示「已连接」
```

要点：

- **只需要域名**：`e10 --base-url oa.example.com auth login`，协议省略时自动补 `https://`；
- `--is-connector true` 时 stdout 只输出一行授权地址，其余信息走 stderr；
- CLI 不自开浏览器（`authSuppressBrowser: true`），由宿主打开，避免弹两个窗口；
- 已有有效会话时直接复用并退出 0，不重复弹页面（需要重新授权加 `--force`）；
- 多套 OA 并存：不同域名自动派生不同的环境名（`oa_example_com`），互不覆盖。

### 连本地中转页也不经过（可选）

`authUrlDomain` 是固定域名，所以通用分发时写 `127.0.0.1`（每客户域名不同）。
如果是**给某一套 OA 专用**的连接器，可以把域名写死，让 CLI 直接输出 OA 授权页：

```json
"authUrlDomain": "oa.example.com"
```

```bash
export E10_AUTH_URL_DOMAIN=oa.example.com   # 与 authUrlDomain 一致
e10 --is-connector true auth login
# → https://oa.example.com/oauth2/authorize?corpid=...&redirect_uri=...&state=...
```

此时宿主打开的就是 OA 自己的页面，地址栏也是 OA 域名。授权完成后仍回调本机网关
（OA 应用的 `redirect_uri` 白名单需包含 `http://127.0.0.1:17680/oauth/callback`）。

## 一、两代系统对比

| 维度 | E10（e-cology 10 / eteams 开放平台） | E9（e-cology 9 开放平台） |
| --- | --- | --- |
| 应用凭据 | `corpid` + `app_key` + `app_secret` | `appid` + 应用公钥（spk） |
| 应用换令牌 | `GET /oauth2/authorize` → `POST /oauth2/access_token` | `POST /api/ec/dev/auth/applytoken`（RSA 签名） |
| 令牌生命周期 | access_token 2h / refresh_token 24h | token 约 25 min |
| 业务鉴权 | query `access_token`（或 header `accessToken`） | header `token` + `userid` |
| **人员登录** | OA 自带 OAuth2 授权页；未开放时用账号密码校验接口 | 无第三方授权页，由本网关提供登录页调用系统登录校验 |
| 人员身份参数 | 多数接口用 `userid`（人员 ID） | header `userid`（人员 ID） |
| 其它应用认证 | 无认证令牌 / Http Basic / 普通认证（MD5/SHA1） | 无 |
| 数据加密 | AES（CBC/ECB/CFB）或 RSA，可配 | 无统一加密配置 |

## 二、应用授权登录（面向人）

一条命令，只给域名：

```bash
e10 --base-url oa.example.com auth login   # 推荐：只指定域名
e10 auth login                              # 已登录过 / 页面里记住过地址时
```

它会启动（或复用）本机授权网关，打开 `/login` 应用授权页，然后按环境能力自动选择登录路径：

| 环境 | 路径 | 说明 |
| --- | --- | --- |
| E10 已开放浏览器授权页 | **OA 应用授权页**（首选） | 浏览器直接跳到 OA 的 `/oauth2/authorize`，用户在 OA 页面登录并确认授权，回调后落库 |
| E10 未开放浏览器授权页 | **账号密码登录** | 网关调 `checkAccount` 校验账号密码 → `get_logintoken` 换本系统令牌 → `getUserInfo` 识别人员 |
| E9 | **网关提供的登录页** | 网关调 `POST /api/hrm/login/checkLogin` 校验 OA 账号密码并保留会话 Cookie，再用 appid+RSA 换业务令牌 |

判断依据是 `GET /oauth2/authorize` 的响应：返回 HTML/302 说明有浏览器授权页；直接返回 JSON（服务端签发 code）说明没有，自动回退到账号密码表单。

### 2.1 E10 浏览器授权时序

```text
CLI                     网关(127.0.0.1:17680)            浏览器                     OA
 │ auth login                  │                           │                        │
 │ 打开 /login?profile=xxx ───▶│ 自动 prepare              │                        │
 │                             │ 探测到可浏览器授权        │                        │
 │                             │── 302 /oauth2/authorize ─▶│ 打开 OA 登录/授权页 ──▶│
 │                             │                           │◀─ 用户登录并同意授权 ──│
 │                             │◀── /oauth/callback?code&state ──────────────────────│
 │                             │  code 换 access_token、识别人员、写会话             │
 │ 轮询 /api/login/session ───▶│                           │ 展示「授权完成」        │
 │◀── 会话就绪，退出并打印身份 ─│                           │                        │
```

- `state` 一次性、10 分钟有效，回调时校验；
- 回调地址是网关的 `/oauth/callback`，不占用额外端口，也不依赖本地临时服务；
- 会话直接写入 CLI 的配置目录，因此**浏览器里点完，终端和对话里的智能体立刻可用**。

### 2.2 E10 账号密码登录（回退路径）

用的是开放平台文档里的三个标准接口 + 一个补充接口：

| 接口 | 作用 |
| --- | --- |
| `POST /api/basicserver/v1/logincheck/checkAccount` | 账号密码校验，返回 `employeeId`（人员 ID）、`userId`（账号 ID）、`tenantKey` |
| `POST /oauth2/get_logintoken` | 按登录账号换取本系统令牌 `etLoginToken`（支持 account / id / JOB_NUM / EMAIL / MOBILE / loginID） |
| `POST /oauth2/getUserInfo` | 按 `eteams_token` 查人员信息（姓名、部门等） |
| `POST /api/basicserver/v1/login/findAccount` | 查该人员绑定的多个账号：登录名 / 工号 / 手机 / 邮箱 |

因此账号登录不需要用户提供密码给第三方保存：密码只用于向 OA 校验一次，**不落盘**。

### 2.3 E9 登录页

E9 没有面向第三方的 OAuth 授权页，本套件补上这一层：

```text
浏览器 → 网关 /login（E9 模式）→ 输入 OA 账号密码
      → 网关 POST /api/hrm/login/checkLogin（E9 系统内置登录校验）
      → 保留会话 Cookie + 解析人员 userid
      → appid + RSA 换业务 token
      → 保存会话
```

若目标环境未开放登录校验接口（404/405），会提示改用应用凭据方式（`--appid` + `--spk` + `--userid`）。

## 三、多账号与身份选择

现实中「人」和「账号」不是一对一：

- **一个人员可以绑定多个登录账号**（登录名、工号、手机号、邮箱，见 `findAccount`）；
- **一个登录账号也可能对应多个人员档案**（集团多分部/多套人员档案，见 `checkAccount` 的 `employeeId` 与 `getUserInfo` 的差异）。

所以会话里保存的是「身份候选列表 + 当前身份」：

```json
{
  "accessToken": "at-1",
  "session": { "method": "oauth2-browser", "account": "zhangsan", "loginAt": "2026-12-01T..." },
  "identities": [
    { "userId": "1001", "name": "张三", "dept": "研发中心", "jobNum": "A001", "accounts": { "mobile": "138..." } }
  ],
  "activeUserId": "1001"
}
```

规则：

1. 只解析出一个身份 → 自动选中，直接可用；
2. 解析出多个身份 → **不猜**，登录页展示候选卡片让用户点选；命令行会返回
   `auth/ambiguous_identity` 并列出候选，提示 `e10 auth identity use <序号|账号|userid>`；
3. 单次调用想换人 → `--as <账号|userid|姓名>`，不改变会话默认身份；
4. 切换/查看/移除身份：

```bash
e10 auth identity            # 列出身份，* 为当前身份
e10 auth identity use 2      # 按序号
e10 auth identity use zhangsan
e10 auth identity remove 2
```

需要 `userid` 的接口在调用时自动注入当前身份；不需要的接口不受影响。
E9 的 `userid` header 同样来自当前身份。

## 四、E10 应用级认证（无人在场场景）

CI、定时任务等没有「人」的场景，仍可用应用凭据直接换令牌：

```bash
e10 config init --base-url https://oa.example.com --app-key xxx --app-secret yyy --corpid zzz
e10 auth login --direct          # 直接换应用令牌，不打开浏览器
```

四种应用认证方式：

| 方式 | 请求参数 | 说明 |
| --- | --- | --- |
| OAuth2 | `access_token` | 默认，2 小时，自动刷新 |
| 无认证 | `access_token`（永久） | 仅创建者可见，**必须**配置 IP 白名单 |
| Http Basic | `access_name`、`access_pwd`、`corpid`、`secret_key?` | 密码明文 |
| 普通认证 | 同上，`access_pwd` 用 MD5/SHA1 加密 | 支持签名 secret_key |

```bash
e10 config set --auth-mode basic --access-name api_user --access-pwd '***' --corpid <corpid>
e10 config set --auth-mode noauth --access-token <永久令牌>
```

认证参数可放 query 或 header（下划线→驼峰）：`e10 api call <id> --auth-in header`。

刷新策略：令牌剩余 < 60 秒自动刷新；业务调用收到 `200007/200008/-2` 时强制换令牌并**重试一次**；
刷新令牌时用 `patchToken` 合并写入，不会清掉会话里的身份信息。

## 五、E9 appid + RSA 签名

```text
secret = Base64( RSA_PKCS1( "appid timestamp", spk公钥 ) )
POST /api/ec/dev/auth/applytoken
     header: appid / time / secret      （同时带 form 参数，兼容不同版本）
→ { status: true, token: "...", secrettoken: "..." }

业务调用：POST /api/...   header: token: <token>, userid: <人员ID>
```

实现位置：`src/client/e9auth.js`。公钥来自 E9 后台注册应用，必须由管理员提供；时间戳为毫秒，服务端偏差 > 5 分钟会失败。

## 六、授权网关（页面 + 接口）

```bash
e10 auth serve --port 17680 --open     # 常驻网关，多终端共享
e10 auth login                          # 临时拉起网关，登录完即退出
```

### 6.1 页面

| 路径 | 说明 |
| --- | --- |
| `/login` | **应用授权登录页**（默认入口）：自动识别 E9/E10 → 直达 OA 授权页 / 账号登录 → 身份选择 → 完成 |
| `/authorize` | 高级配置页：手工填写应用凭据、四认证方式切换、系统探测（部署与排障用） |
| `/oauth/authorize` | OAuth2 入口，供第三方系统按标准授权码流程接入 |

`/login` 的四个视图：连接系统（**只需填一个域名**）→ 登录授权 → 选择身份 → 完成。
若该环境还没登记应用凭据，会多出一屏「登记应用凭据」（`app_key / app_secret / corpid`，E9 为 `appid / spk`），
由管理员填一次即可，普通用户不会再看到。

### 6.2 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/healthz` | 健康检查 |
| POST | `/api/login/prepare` | 识别系统、返回登录方式（`browser` / `account` / `credentials`）与授权页地址 |
| POST | `/api/login/profile` | 补录应用凭据（仅回环地址），供 `/login` 的「登记应用凭据」视图使用 |
| POST | `/api/login/account` | 账号密码登录，返回身份候选并落库会话 |
| POST | `/api/login/identity` | 多身份时选定本次使用的人员 |
| GET | `/api/login/session?profile=` | 查询会话与身份（CLI 轮询用） |
| GET | `/oauth/callback` | OA 授权页回调：code 换令牌 → 识别人员 → 保存会话 |
| GET | `/api/env/detect?baseUrl=` | 识别 E9 / E10 |
| POST | `/api/auth/authorize` | 按参数执行授权（高级配置页使用），签发一次性 code |
| POST | `/oauth/token` | code 换网关令牌 + OA 令牌 + profile |
| POST | `/api/auth/refresh` | 重新向 OA 申请令牌 |
| GET | `/api/auth/status?profile=` | 授权状态 |
| POST | `/api/auth/logout` | 吊销网关令牌 |
| GET | `/api/profiles` | 已授权环境列表（不含凭据） |

请求/响应示例见 `skills/e10-auth/references/gateway.md`。

## 七、安全边界

1. **回环限定**：只有 `127.0.0.1 / ::1` 请求 `/oauth/token` 才返回凭据；远程调用只拿到非敏感 profile。
2. **一次性 code / state**：5–10 分钟有效、使用即失效、校验 `redirect_uri`。
3. **密码不落盘**：账号登录只把密码用于一次校验，会话里只保存令牌与身份标识。
4. **本地存储**：`~/.e10-mcp` 目录 0700、文件 0600；令牌与配置分离，便于单独清理。
5. **不落日志**：CLI 不打印明文令牌；`--dry-run` 的 URL 已脱敏。
6. **跨机部署**：`--host 0.0.0.0` 时必须加反向代理 + 鉴权 + IP 白名单，并关闭 `/api/profiles` 的公网访问。

## 八、故障对照

| errcode / subtype | 含义 | 处置 |
| --- | --- | --- |
| `account_invalid` | 账号或密码不正确 | 核对 OA 登录账号；域认证/验证码环境改用应用凭据 |
| `identity_missing` | 登录成功但没解析出人员 | 检查 `checkAccount` 是否返回 `employeeId`、应用是否开通基础服务接口 |
| `ambiguous_identity` | 多身份未选择 | `e10 auth identity use <序号>` 或调用时 `--as` |
| `identity_not_found` | 指定身份不存在 | 先 `e10 auth identity` 看候选 |
| `e9_login_unsupported` | E9 未开放登录校验 | 改用 `--appid` + `--spk` + `--userid` |
| 100003 / 100007 | corpid 空/无效 | 核对开发者资料，注意多团队切换 |
| 100008 | app_key 无效或应用未发布 | 检查应用状态与类型 |
| 200004 | code 无效 | 重新授权（一次性 + 10 分钟） |
| 200005 | app_key/app_secret 不匹配 | 重置 secret 后重配 |
| 200007 / 200008 | access_token 无效/为空 | 自动刷新；仍失败看是否被顶号 |
| 300001 | refresh_token 失效 | 24 小时，重新授权 |
| 400001 | IP 不在白名单 | 无认证/Basic 必配白名单 |
| `auth/e9_applytoken_failed` | E9 签名失败 | appid/公钥、IP 白名单、时间偏差 |

完整排查流程见 `skills/e10-auth/references/troubleshooting.md`。
