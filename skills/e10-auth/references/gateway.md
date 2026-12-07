# 授权网关接口说明（给第三方系统 / 自建前端接入）

授权网关是一个零依赖的本地 HTTP 服务，既能给 CLI 提供浏览器授权，也能作为第三方系统的统一授权入口。

```bash
e10 auth serve --port 17680          # 默认 127.0.0.1:17680
e10 auth serve --port 17680 --open   # 顺带打开授权页
```

## 一、页面

| 路径 | 说明 |
| --- | --- |
| `GET /login` | **应用授权登录页**（默认入口）：自动识别 E9/E10 → 直达 OA 授权页 / 账号登录 → 身份选择 → 完成。带 `auto=1` 时打开即自动探测并跳转 |
| `GET /authorize` | 高级配置页：E10 / E9 两个 Tab，手工填应用凭据、检测系统类型、授权并保存 |
| `GET /oauth/authorize?client_id=&redirect_uri=&state=` | 标准 OAuth2 授权入口，授权完成后 302 回 `redirect_uri?code=...&state=...` |

`/login` 的视图：连接系统（**只需填域名**）→ 登录授权 → 选择身份 → 完成。
仅当该 OA 还没登记应用凭据时，多出一屏「登记应用凭据」（`POST /api/login/profile`），由管理员填一次。

## 二、接口

### 1. 健康检查

```http
GET /healthz
→ { "ok": true, "name": "e10-mcp", "version": "1.0.0", "system": "win32" }
```

### 2. 系统类型探测

```http
GET /api/env/detect?baseUrl=https://oa.example.com
→ { "ok": true, "system": "e10", "message": "检测到 E10 开放平台（OAuth2）" }
```

### 3. 执行授权（页面调用）

```http
POST /api/auth/authorize
Content-Type: application/json

{
  "system": "e10",              // e10 | e9
  "profileName": "default",
  "baseUrl": "https://oa.example.com",
  "corpid": "xxx",
  "appKey": "xxx",
  "appSecret": "xxx",
  "userId": "1001",
  "redirect_uri": "http://127.0.0.1:17682/callback",  // 可选
  "state": "abc"                                     // 可选
}
→ {
  "ok": true,
  "profile": "default",
  "system": "e10",
  "baseUrl": "https://oa.example.com",
  "oa": { "accessToken": "abcd****wxyz", "expiresIn": 7200 },
  "redirect": "http://127.0.0.1:17682/callback?code=...&state=abc"
}
```

E9 请求体：

```json
{ "system": "e9", "baseUrl": "https://oa9.example.com", "appid": "...", "spk": "...", "userId": "1001" }
```

### 4. code 换令牌

```http
POST /oauth/token
{ "grant_type": "authorization_code", "code": "...", "client_id": "e10-cli", "redirect_uri": "..." }
→ {
  "ok": true,
  "access_token": "<网关令牌>",
  "token_type": "Bearer",
  "expires_in": 7200,
  "profile": { "system": "e10", "baseUrl": "...", "corpid": "...", "appKey": "...", "appSecret": "...", "userId": "..." },
  "oa": { "accessToken": "...", "refreshToken": "...", "expiresIn": 7200 }
}
```

- code 一次性、5 分钟有效。
- `profile` 里的凭据**只有回环地址（127.0.0.1 / ::1）请求时才会返回**，供本机 CLI 落库；远程调用只返回非敏感字段。

### 5. 应用授权登录（面向人）

```http
POST /api/login/prepare
{ "profile": "default", "baseUrl": "https://oa.example.com" }
→ {
  "ok": true, "profile": "default", "system": "e10", "baseUrl": "...",
  "mode": "browser",            // browser / account / credentials（缺应用凭据）
  "authorizeUrl": "https://oa.example.com/oauth2/authorize?corpid=...&redirect_uri=...&state=...",
  "autoRedirect": true,
  "reason": "", "detect": "检测到 E10 开放平台（OAuth2）"
}
```

```http
POST /api/login/profile        # 补录应用凭据（仅回环地址）
{ "profile": "default", "appKey": "...", "appSecret": "...", "corpid": "..." }
→ { "ok": true, "profile": "default" }

POST /api/login/account
{ "profile": "default", "baseUrl": "...", "account": "zhangsan", "password": "***" }
→ {
  "ok": true, "system": "e10",
  "identities": [
    { "userId": "1001", "name": "张三", "dept": "研发中心", "accounts": { "mobile": "138..." } },
    { "userId": "205",  "name": "李四", "dept": "上海分部" }
  ],
  "session": { "loggedIn": true, "method": "account", "activeUserId": null, "ambiguous": true }
}
```

- E10：`checkAccount` 校验 → `get_logintoken` 换本系统令牌 → `getUserInfo` 识别人员；
- E9：`POST /api/hrm/login/checkLogin` 校验 → 保留会话 Cookie → appid+RSA 换业务令牌；
- 密码只用于一次校验，不落盘。

```http
POST /api/login/identity
{ "profile": "default", "userId": "205" }
→ { "ok": true, "identity": { "userId": "205", "name": "李四" }, "session": { "activeUserId": "205" } }

GET /api/login/session?profile=default
→ { "ok": true, "session": { "loggedIn": true, "method": "oauth2-browser", "activeUserId": "1001", "ambiguous": false, "identities": [...] } }
```

`GET /oauth/callback?code=&state=` 由 OA 授权页回调，网关在此完成 code 换令牌、识别人员、落库会话，
并渲染登录页的「完成 / 选择身份」视图。`state` 一次性、10 分钟有效。

### 6. 其它

| 接口 | 说明 |
| --- | --- |
| `POST /api/auth/refresh` `{profile}` | 重新向 OA 申请令牌 |
| `GET /api/auth/status?profile=` | 查询该环境的授权状态 |
| `POST /api/auth/logout` `{token}` | 吊销网关令牌 |
| `GET /api/profiles` | 列出已授权环境（不含凭据） |

错误统一为：

```json
{ "ok": false, "error": { "type": "usage", "subtype": "corpid_required", "message": "E10 OAuth2 需要填写 corpid" } }
```

HTTP 状态码映射：`usage/config` → 400，`auth` → 401，其它 → 500。

## 三、第三方接入示例

```js
// 1) 引导用户到授权页
const authUrl = `http://127.0.0.1:17680/oauth/authorize?client_id=my-app&redirect_uri=${encodeURIComponent(cb)}&state=${state}`;

// 2) 回调里用 code 换令牌
const res = await fetch('http://127.0.0.1:17680/oauth/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ grant_type: 'authorization_code', code, redirect_uri: cb, client_id: 'my-app' }),
});
const { oa, profile } = await res.json();
// oa.accessToken 可直接用于调用开放平台接口（记得按 profile.authMode 处理认证参数）
```

## 四、部署注意

- 默认绑定 `127.0.0.1`，仅本机可访问；跨机使用需 `--host 0.0.0.0` 并自行加反向代理与鉴权。
- 会话写入 `~/.e10-mcp/tokens/<profile>.json`（0600），包含令牌、登录方式、身份候选；密码不落盘。
- 网关自身的 code/token 缓存在内存，重启即失效。
- 生产环境建议把网关放在内网、限制来源 IP，并关闭 `/api/profiles` 的公网访问。
