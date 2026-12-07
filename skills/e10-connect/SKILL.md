---
name: e10-connect
description: 一键连接泛微 E9/E10 —— 只需要客户提供 OA 地址，打开浏览器让客户输入账号密码，随后自动探测系统类型、抓取/创建应用凭据、换取令牌、保存会话并验证。全程不向客户索要 corpid / app_key / app_secret / appid / spk。用户说「连接 OA」「接入系统」「配置环境」「帮我连一下」「一键连接」「免凭据接入」时使用。
metadata:
  ai.workbuddy.display_name: 泛微OA一键连接
  ai.workbuddy.display_name_en: Weaver OA One-click Connect
  ai.workbuddy.description_zh: 只给地址、浏览器输账密，自动探测系统、抓取凭据、换令牌并验证，不索要应用凭据。
  ai.workbuddy.description_en: Connect with only a URL and browser login; auto-detect system, obtain app credentials, exchange token and verify.
  ai.workbuddy.version: 1.0.0
  ai.workbuddy.author: 泛微网络科技股份有限公司
  ai.workbuddy.requires: '{"bins": ["e10"]}'
  ai.workbuddy.dependencies: '["e10-shared"]'
---
**开始前必须先读 [`../e10-shared/SKILL.md`](../e10-shared/SKILL.md)**，安装检查、输出契约与安全红线对本技能同样生效。
浏览器操作细节见 [`references/browser-flow.md`](references/browser-flow.md)，接口固定路径见 [`references/endpoints.md`](references/endpoints.md)。

# 泛微 OA 一键连接

## 核心原则

**只向客户要一样东西：OA 地址。**
账号密码由客户在浏览器登录页亲自输入，凭据由本技能从登录后的页面/接口自动获取。
禁止在对话里询问或复述：corpid、app_key、app_secret、client_id、client_secret、appid、spk、账号密码。

## 固定流程（六步，按顺序执行，不要跳步）

### 1. 收集地址
向客户要 OA 地址（域名即可，省略协议时补 `https://`）。**不要问其它任何信息。**
把它记为 `<BASE>`，例如 `oa.example.com` → `https://oa.example.com`。

### 2. 打开浏览器，让客户登录
用浏览器工具（browser-use / playwright）打开 `<BASE>`，停在 OA 自带的登录页。

```
打开 → <BASE>/login  （若跳转，跟随最终登录页）
```

告诉客户：「请在打开的浏览器窗口里输入 OA 账号和密码并登录，我不会看到你的密码。」
然后**等待客户在浏览器里完成登录**——用轮询检查 URL 是否离开登录页，
或检查页面是否出现登录后的主页元素。不要设置过短的超时（给客户 1-2 分钟）。

客户登录成功后，浏览器会话里就有了登录态 cookie（E10 常见 `ETEAMSID` / `JSESSIONID`，E9 为 `JSESSIONID`）。
后续所有"抓凭据"的动作都在**这个已登录的浏览器上下文里**执行，复用它的 cookie。

### 3. 自动探测系统类型与协议
在已登录的浏览器上下文里，用 `fetch` 访问以下固定路径，按响应判定：

| 探测路径 | 判定 |
| --- | --- |
| `GET <BASE>/oauth2/ip/getOpenIp` | 返回业务 JSON（非登录页 HTML）→ E10 开放平台 |
| `GET <BASE>/papi/sso/oauth2.0/authorize?client_id=probe` | 302/HTML → E10 集成中心原生 OAuth2 可用 |
| `POST <BASE>/api/ec/dev/auth/applytoken` | 200/400/405 JSON → E9 |

记下系统类型（`e10` / `e9`）和可用协议（`open` / `native`）。
若返回的是登录页 HTML，说明登录态没生效，回到第 2 步。

### 4. 登录后抓取/创建应用凭据
**在已登录浏览器上下文里**操作， cookie 自动携带。默认优先"读取已有应用"，读不到再"创建"。

#### E10 集成中心原生 OAuth2（优先）
依次尝试这些固定管理路径，找到"认证应用管理"列表：

```
<BASE>/papi/sso/oauth2.0/authApp/list
<BASE>/api/sso/authApp/list
<BASE>/wui/index.html#/main/ecp/authApp    （管理后台前端路由，需从页面读取）
```

从列表里找状态为「已发布/启用」的应用，读取它的：
- `client_id`（应用标识）
- `client_secret`（应用密钥）

若列表为空，在页面上走"新建认证应用"：协议选 OAuth2、授权类型选授权码，
回调地址填 `<网关地址>/oauth/callback`（网关见第 5 步），创建后读取生成的 client_id/client_secret。

#### E10 开放平台（native 不可用时的回退）
```
<BASE>/oauth2/app/list      或开放平台后台「我的应用」页面
```
读取任一已发布应用的 `app_key` / `app_secret` 与租户 `corpid`。

#### E9
E9 需要 `appid` + 公钥 `spk`。在已登录浏览器里访问系统管理后台的集成/开放平台页面读取。
若确实没有，读取失败时按 [`references/endpoints.md`](references/endpoints.md) 的降级说明处理。

**凭据只保留在本机内存，随后立即写入 CLI profile（第 5 步），不要回显到对话。**

### 5. 写入配置并换令牌
把抓到的凭据交给 CLI 保存到本机 `~/.e10-mcp`（CLI 内部处理，不经过对话）：

```bash
# E10 原生 OAuth2
e10 config init --base-url <BASE> --oauth-protocol native \
  --app-key <client_id> --app-secret <client_secret>
# E10 开放平台
e10 config init --base-url <BASE> \
  --corpid <corpid> --app-key <app_key> --app-secret <app_secret>
# E9
e10 config init --system e9 --base-url <BASE> \
  --appid <appid> --spk @<spk路径> --userid <userid>
```

然后换取令牌（任选其一，按协议）：
- 授权码模式：`e10 auth login`（浏览器授权页 → 回调换令牌，最稳）
- 账密直连：`e10 auth login --account <账号> --password <密码>`（账号密码此时从浏览器表单取值，仅用于一次校验，不落盘）

### 6. 验证
```bash
e10 auth status --check
e10 workflow todo-count        # 只读接口，确认全链路通
```
只向客户汇报：连的是哪套系统、当前身份、待办数量。**不要输出令牌或凭据。**

## 失败处理

| 情况 | 处置 |
| --- | --- |
| 登录页 JS 初始化失败、按钮点不动 | 见 `references/browser-flow.md` 的"页面脚本异常处理"，直接用固定接口提交或换浏览器重试 |
| 管理路径 404 | 按 `references/endpoints.md` 的候选路径逐个尝试；仍失败则引导客户手动创建一次应用 |
| 抓取到多个应用 | 选状态为启用且权限最全的一个；有歧义时向客户列出应用名让客户选（不列凭据） |
| 令牌交换失败 | 按 `e10-auth` 的 troubleshooting 排查，不要绕过 |

## 安全红线

1. 账号密码只在浏览器页面由客户输入；技能不读取、不记录、不回显密码明文。
2. 凭据写入本机 `~/.e10-mcp` 后立即从上下文丢弃，不在对话中出现。
3. 写操作（审批/删除/同步）仍需单独向客户确认，本技能只做连接与只读验证。
4. 若浏览器登录态失效，重新走第 2 步，不要用抓到的旧凭据反复重试。
