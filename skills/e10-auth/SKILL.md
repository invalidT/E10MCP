---
name: e10-auth
description: 泛微 OA 授权与登录状态管理：应用授权登录（直达 OA 授权页 / 账号登录）、会话自动保存、多账号身份选择、E10 OAuth2 与四种应用认证、E9 appid+RSA 签名、令牌刷新、多环境 profile、授权故障排查。用户提到登录、授权、连接 OA、令牌过期、切换环境、切换人员身份、E9/E10 接入时使用。
metadata:
  ai.workbuddy.display_name: 泛微OA授权助手
  ai.workbuddy.display_name_en: Weaver OA Authorization Assistant
  ai.workbuddy.description_zh: 管理 E9/E10 授权：应用授权登录（OAuth 授权页 / 账号登录）、多身份选择、OAuth2 换令牌、E9 RSA 签名、令牌刷新与授权排障。
  ai.workbuddy.description_en: Manage E9/E10 authorization: browser consent page, OAuth2 code exchange, E9 RSA signing, token refresh, multi-environment profiles and troubleshooting.
  ai.workbuddy.version: 2.0.0
  ai.workbuddy.author: 泛微网络科技股份有限公司
  ai.workbuddy.requires: '{"bins": ["e10"]}'
  ai.workbuddy.dependencies: '["e10-shared"]'
  ai.workbuddy.cliHelp: e10 auth --help
---
**开始前必须先读 [`../e10-shared/SKILL.md`](../e10-shared/SKILL.md)**。认证、连接器判据、CLI 独占凭证、输出契约、高风险写确认、安全红线以该文件为准。未登录时走 `e10-connect` 默认授权入口。`--is-connector` 本任务内只判定一次。

# 泛微 OA 授权助手

## 适用场景

- 用户要「连 OA / 登录 / 授权 / 绑定 OA / 换环境 / 令牌过期了」
- 需要判断当前连的是哪套系统（E9 还是 E10）、哪个租户
- 要先跑通认证，之后才能用 `e10-org`、`e10-workflow` 等业务技能

## 先判断是哪一代系统

E9 与 E10 的认证机制完全不同，**不要混用**：

| | E10（e-cology 10 / eteams 开放平台） | E9（e-cology 9 开放平台） |
| --- | --- | --- |
| 凭据 | corpid + app_key + app_secret | appid + 应用公钥（spk） |
| 换令牌 | `GET /oauth2/authorize` 取 code → `POST /oauth2/access_token` | `POST /api/ec/dev/auth/applytoken`（RSA 签名） |
| 令牌形态 | access_token（2 小时）+ refresh_token（24 小时） | token（约 25 分钟） |
| 业务调用 | query 带 `access_token`（或 header accessToken） | header 带 `token` + `userid` |
| 其他方式 | 无认证令牌 / Http Basic / 普通认证（密码 MD5/SHA1） | 无 |

不确定时让页面或接口判断：

```bash
# 页面自动探测（调用 /api/env/detect）
e10 auth serve --open
# 或直接探测
curl "http://127.0.0.1:17680/api/env/detect?baseUrl=https://oa.example.com"
```

## 授权入口：默认就是「登录 OA」，不是填表

### 1）应用授权登录（默认，推荐）

**只给域名就行**，不要向用户索取 app_key / corpid：

```bash
e10 --base-url oa.example.com auth login    # 推荐：域名即可，协议可省略
e10 auth login                              # 域名已记住时
e10 --base-url oa.example.com --profile prod auth login   # 多套 OA 时命名环境
```

客户端（WorkBuddy）点「连接」等价于：

```bash
e10 --is-connector true auth login --agent_type workbuddy
```

此时 CLI 不自开浏览器，只在 stdout 输出一行 `http://127.0.0.1:<port>/login?...`，
由客户端打开；页面会**立刻 302 到 OA 自己的授权页**，登录完成后 CLI 退出 0。
已有有效会话会直接复用（要重新登录加 `--force`）。

流程：CLI 拉起网关（默认 `127.0.0.1:17680`）→ 打开 `/login` 应用授权页 →
页面按环境能力自动选择：

| 环境 | 走法 |
| --- | --- |
| E10 有浏览器授权页 | 浏览器直接跳到 OA 的 OAuth2 授权页，用户在 OA 侧登录并同意 → 回调 `/oauth/callback` → 换令牌、识别人员、落库 |
| E10 无浏览器授权页 | 账号密码表单 → `checkAccount` 校验 → `get_logintoken` 换本系统令牌 → `getUserInfo` 识别人员 |
| E9 | 网关提供的登录页 → `POST /api/hrm/login/checkLogin` 校验 → 保留会话 Cookie → appid+RSA 换业务令牌 |

若该 OA 还没登记应用凭据（E10 需要 `app_key / app_secret / corpid`，E9 需要 `appid / spk`），
授权页会多一屏「登记应用凭据」。这是**管理员/实施动作**，不要让普通用户去找这些值；
命令行等价写法是 `e10 config set --profile <名称> --app-key ... --app-secret ... --corpid ...`。

登录成功后**会话自动保存**（令牌 + 登录方式 + 身份候选），CLI 轮询到结果即退出；
之后终端、对话中的智能体、MCP 客户端都自动携带授权信息，用户不需要再操作。

### 2）账号密码登录（没有浏览器时）

```bash
e10 auth login --account zhangsan --password '***'
```

密码只用于向 OA 校验一次，**不落盘**；会话里只保存令牌与身份标识。

### 3）参数直连（自动化 / 无人值守，无人员身份）

```bash
e10 config init --base-url https://oa.example.com \
  --corpid <corpid> --app-key <app_key> --app-secret <app_secret>
e10 auth login --direct

# E9
e10 config init --system e9 --base-url https://oa.example.com \
  --appid <appid> --spk "-----BEGIN PUBLIC KEY-----..." --userid <人员ID>
e10 auth login --direct
```

### 4）手工令牌（临时/调试）

```bash
e10 auth set-token --token <access_token> --expires-in 7200
```

## 多账号与身份选择

一个人可能有多个账号，一个账号也可能对应多个人员档案。会话里保存「身份候选 + 当前身份」：

```bash
e10 auth identity                          # 列出身份，* 为当前身份
e10 auth identity use 2                    # 按序号切换
e10 auth identity use zhangsan             # 按账号切换
e10 auth identity remove 2                 # 移除身份
e10 workflow todo --as zhangsan            # 单次指定，不改变默认身份
```

规则：

- 只有一个身份 → 自动选中，无需干预；
- 多个身份 → **不要猜**，`e10 auth status` 会显示候选；调用需要 `userid` 的接口会返回
  `auth/ambiguous_identity`，此时先问用户「用哪个身份」，再执行 `e10 auth identity use`；
- 用户说「用某某的账号操作」→ 用 `--as`，不要改会话默认身份；
- 不要用 A 的令牌冒充 B：身份切换只改 `userid`，令牌始终是登录者自己的。

## 环境（profile）管理

```bash
e10 config list                  # 所有环境
e10 config use prod              # 切换默认环境
e10 config show --reveal         # 查看当前环境（含明文密钥，谨慎）
e10 config set --userid 1001     # 修改默认操作人
e10 config remove old --yes      # 删除环境
```

多环境场景**始终显式带 `--profile`**，避免误操作到别的租户：

```bash
e10 workflow todo --profile test
```

## 状态与令牌

```bash
e10 auth status                  # 本地登录态
e10 auth status --check          # 额外调一次真实接口验证
e10 auth token --json            # 取令牌（脱敏），必要时 --reveal
e10 auth refresh                 # 强制刷新
e10 auth logout                  # 清除当前环境令牌
e10 auth logout --all            # 清除全部
```

CLI 会在令牌到期前自动刷新（OAuth2 用 refresh_token；E9 重新申请），**通常不需要手工 refresh**。

## 认证方式对应的配置项

| authMode | 必填配置 | 说明 |
| --- | --- | --- |
| `oauth2` | `corpid` `appKey` `appSecret` | 默认；code 换令牌 |
| `noauth` | `accessToken` | 永久令牌，**必须配置 IP 白名单** |
| `basic` | `accessName` `accessPwd` `corpid`（+`secretKey`） | 每次请求带凭据 |
| `normal` | 同上 + `pwdHash`（md5/sha1） | 密码按算法加密后传输 |

```bash
e10 config set --auth-mode basic --access-name api_user --access-pwd '***' --corpid <corpid>
```

## 数据加密（可选）

应用在开放平台开启了 AES/RSA 数据加密时，需要同步配置，否则接口会返回解密失败或非 JSON：

```bash
# AES：密钥须与开放平台一致（16 位字符）
e10 config encrypt --type aes --key 1234567890abcdef --mode ecb

# RSA：公钥加密请求、私钥解密响应
e10 config encrypt --type rsa --public-key @./pub.pem --private-key @./pri.pem

# 关闭
e10 config encrypt --type none
```

认证参数（access_token 等）不参与加密，CLI 已自动处理。

## 排障顺序

1. `e10 doctor` → 凭据是否齐
2. `e10 auth status --check` → 令牌与连通性
3. `e10 auth token --json` → 能否拿到令牌
4. 仍失败 → 读 [`references/troubleshooting.md`](references/troubleshooting.md) 的 errcode 表

## 安全红线

- 不向用户索取 app_secret / 永久令牌；应用凭据由管理员在部署时配置。
- 需要登录时优先引导 `e10 auth login`（在 OA 页面登录）；只有在无浏览器环境才用 `--account/--password`，并说明密码不会落盘。
- 不在回复中展示令牌明文（`--reveal` 仅用于用户本机调试）。
- 不把凭据写进脚本、文档或工单。
- 授权网关默认只监听 `127.0.0.1`；`--host 0.0.0.0` 需用户明确要求并了解风险。

## Reference

| 主题 | 文件 |
| --- | --- |
| E10 OAuth2 / 认证参数传递 / 加解密 | [`references/e10-oauth.md`](references/e10-oauth.md) |
| E9 appid + RSA 签名 | [`references/e9-appid.md`](references/e9-appid.md) |
| 应用授权登录与多身份模型 | [`references/identity.md`](references/identity.md) |
| 授权网关接口（给第三方系统接入） | [`references/gateway.md`](references/gateway.md) |
| errcode 与故障处理 | [`references/troubleshooting.md`](references/troubleshooting.md) |
| 认证相关接口（3 个） | [`references/api-auth.md`](references/api-auth.md) |
