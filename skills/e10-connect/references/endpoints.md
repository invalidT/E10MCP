# 一键连接：固定请求路径清单

所有路径都相对于客户给的 `<BASE>`（OA 根地址，不带 `/api`）。
在**已登录的浏览器上下文**里用 `fetch` 访问，浏览器会自动携带登录态 cookie。

## 1. 系统类型探测

| 顺序 | 路径 | 方法 | 判定 |
| --- | --- | --- | --- |
| 1 | `/oauth2/ip/getOpenIp` | GET | 业务 JSON → E10 开放平台在线 |
| 2 | `/papi/sso/oauth2.0/authorize?client_id=probe&response_type=code` | GET | 302 或授权页 HTML → E10 集成中心原生 OAuth2 可用 |
| 3 | `/api/ec/dev/auth/applytoken` | POST | JSON（含 status/token）→ E9 |

判定逻辑：返回 `text/html` 且是登录页 → 登录态失效，重新登录；
返回业务 JSON 或 302 到业务页 → 登录态有效。

## 2. 凭据获取路径（按优先级逐个尝试）

### E10 集成中心原生 OAuth2
```
GET  /papi/sso/oauth2.0/authApp/list
GET  /papi/sso/oauth2.0/client/list
GET  /api/sso/authApp/list
GET  /api/hrm/resful/getAuthAppList
```
管理后台前端路由（从页面 DOM 或 XHR 读取，非直接 API）：
```
/wui/index.html#/main/ecp/authApp
/wui/index.html#/main/sso/authApp
/eteams/admin/authApp
```
列表项字段：`clientId` / `client_id` / `appKey`、`clientSecret` / `client_secret` / `appSecret`、`status`。
只取 `status` 为「已发布 / 启用 / 1 / true」的项。

### E10 开放平台
```
GET /oauth2/app/list
GET /api/ec/dev/auth/app/list
```
开放平台后台前端路由：
```
/wui/index.html#/main/ecp/openPlatform/apps
/oauth2/admin/apps
```
读取字段：`appKey`、`appSecret`、`corpid`（corpid 也可能在页面全局 `window.__CORPID__` 或开发者资料区）。

### E9
```
GET /api/ec/dev/auth/app/list       （需登录态）
```
前端路由：
```
/wui/index.html#/main/ecp/ecApp
```
读取字段：`appid`、公钥 `spk`（或 `appsecret`）、默认操作人 `userid`。

## 3. 新建应用（读到已有应用失败时）

若管理页面提供「新建」按钮，在浏览器里点选：
- 协议：OAuth2 / 认证应用
- 授权类型：授权码（authorization_code）
- 回调地址：`<网关>/oauth/callback`（网关默认 `http://127.0.0.1:17680`）

创建后从详情页读取凭据。**注意**：新建应用可能需要管理员权限；若当前账号无权限，
不要反复尝试，直接请客户用管理员账号登录浏览器再试（仍不索要凭据本身）。

## 4. 凭据 → 令牌

| 协议 | 换令牌路径 | 关键参数 |
| --- | --- | --- |
| E10 原生 授权码 | `POST /papi/sso/oauth2.0/accessToken` | `grant_type=authorization_code`, `client_id`, `client_secret`, `code` |
| E10 原生 密码 | 同上 | `grant_type=password`, `client_id`, `client_secret`, `username`, `password` |
| E10 开放平台 | `POST /oauth2/access_token` | `app_key`, `app_secret`, `grant_type=authorization_code`, `code` |
| E10 开放平台 本系统令牌 | `POST /oauth2/get_logintoken` | `app_key`, `app_security`, `account`（+可选 `authType`） |
| E9 | `POST /api/ec/dev/auth/applytoken` | header `appid`/`time`/`secret`（RSA 签名） |

上层统一走 `e10 auth login` / `e10 config init`，不要手工拼这些请求。

## 新版 E10（eteams 门户）特别注意

实测某些 E10（如 10.0.2501.01 + 智能体门户）：登录后跳 `/portal/view/<id>` 而非 `/wui/index.html`，
前端接口前缀是 `/api/...`，管理路由不是 `#/main/ecp/...`。此时：

- 上面列的 `authApp/list` 等旧路径会全部 404，**不要反复试**；
- 正确做法：在已登录浏览器里点菜单（如「更多应用」「服务中心」「应用设置」），
  同时监听所有 XHR/fetch，从真实请求里反推管理接口路径，再从响应或 DOM 读凭据；
- 本环境实测到的 XHR 前缀形如 `/api/portal/...`、`/api/bs/...`、`/api/auth/menu/check-permission`，
  说明新版把开放平台能力也收敛到了 `/api/` 前缀下；
- 若当前账号无管理权限（页面提示"请登录租户管理平台"等），换管理员账号登录浏览器，仍不索要凭据本身。

## 降级说明

若所有凭据路径都失败（例如应用列表接口在当前版本不存在）：
1. 不要猜测凭据、不要编造 client_id/secret；
2. 用一句话请客户在浏览器里"打开集成中心→认证应用管理，确认是否已有应用"，
   技能在旁观察页面，从 DOM 读取应用标识与密钥；
3. 客户仍未配置应用时，引导其在管理页新建，技能继续观察并读取。
   全程客户不需要把凭据发到对话里。
