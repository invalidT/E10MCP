# 授权故障排查（E9 / E10）

## 一、先分清「没登录」和「登不上」

```bash
e10 auth status --json
```

| 返回 | 含义 | 下一步 |
| --- | --- | --- |
| `loggedIn: true` | 本地有未过期令牌 | 业务报错就不是授权问题，看 `api` 类错误 |
| `loggedIn: false, expired: true` | 令牌过期 | `e10 auth refresh`；refresh_token 也过期则重新 `auth login` |
| `profile_missing` | 没配置环境 | `e10 config init` 或 `e10 auth login` |
| `check.ok: false` | 连通性或凭据有问题 | 看 `check.message` |

## 二、按错误码处置

| errcode | 含义 | 处置 |
| --- | --- | --- |
| `100003` / `100007` | corpId 为空 / 无效 | 核对开放平台「开发者资料」里的 corpId，注意多团队切换 |
| `100008` | app_key 无效或应用未发布 | 应用是否审核通过、类型是否为「通用型应用」 |
| `200004` | code 无效 | 10 分钟有效且一次性，重新执行 `auth login` |
| `200005` | app_key/app_secret 不匹配 | 重新复制凭据（secret 只显示一次，丢过就重置） |
| `200006` | 应用未发布 / grant_type 错 | 检查应用状态与请求参数 |
| `200007` / `200008` | access_token 无效 / 为空 | `e10 auth refresh`；仍有问题看是否被别的系统顶掉 |
| `300001` | refresh_token 失效 | 24 小时有效期，重新授权 |
| `400001` | IP 不在白名单 | 无认证/Basic 应用必须加白；用 `/oauth2/ip/getOpenIp` 查出口 IP |
| `auth/e9_applytoken_failed` | E9 换 token 失败 | appid/公钥不匹配、IP 未加白、时间偏差 |

## 三、按现象处置

### 授权页打不开

- `auth serve` 是否在跑？`curl http://127.0.0.1:17680/healthz`
- 端口被占用：`e10 auth serve --port 17681`
- `auth login` 默认端口是 17680，被占用时用 `--gateway http://127.0.0.1:17681`

### 授权页提交后一直转圈

- 目标 OA 从本机不可达（内网/VPN）：先在浏览器打开 `https://oa地址/oauth2/ip/getOpenIp` 验证
- 证书不受信任：`NODE_EXTRA_CA_CERTS=/path/ca.pem` 后重启网关

### 授权成功但业务调用 401

- 应用认证方式与 `authMode` 不一致（比如应用是 Basic，配置成了 oauth2）
- 请求头下划线被 nginx 丢弃：改用 `--auth-in query`
- E9 缺 `userid`：`e10 config set --userid <人员ID>`

### 换环境后串了租户

- 多环境务必 `--profile`；`e10 config list` 看当前 `*` 指向
- `e10 auth status --json` 里的 `baseUrl` / `system` 是最可靠的判断依据

## 四、不要做

- 不要用另一个 CLI（如 `e10-login`）的登录态冒充本 CLI 的授权状态。
- 不要手工编辑 `~/.e10-mcp/config.json` 里的令牌去「修一下」。
- 不要反复重试 `auth login`；连续失败两次就停下来看错误码。
