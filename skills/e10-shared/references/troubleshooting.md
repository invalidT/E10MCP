# 故障排查：errcode 与常见原因

## 一、授权类

| errcode / subtype | 含义 | 处置 |
| --- | --- | --- |
| `100007` / `100003` | corpId 无效 / 为空 | 到开放平台「开发者资料」复制 corpId |
| `100008` | app_key 无效或应用未发布 | 应用是否审核通过、是否为通用型应用 |
| `200004` | code 无效 | code 10 分钟有效且只能用一次，重新 `e10 auth login` |
| `200005` | app_key 或 app_secret 无效 | 重新核对应用信息（secret 只看得到一次） |
| `200007` / `200008` | 无效 / 空 access_token | 令牌会 2 小时过期，执行 `e10 auth refresh` 或重新登录 |
| `300001` | refresh_token 无效 | refresh_token 24 小时，过期需重新授权 |
| `400001` | 应用白名单 IP 不正确 | 无认证/Basic 应用必须把调用方出口 IP 加白名单 |
| `ip_not_allowed` | 同上（CLI 归一后的 subtype） | 用 `e10 api call` 打 `/oauth2/ip/getOpenIp` 取当前出口 IP |
| `auth/e9_applytoken_failed` | E9 换 token 失败 | appid/公钥不匹配、IP 未加白、服务器时间偏差 > 5 分钟 |

## 二、业务类

| errcode | 含义 | 处置 |
| --- | --- | --- |
| `-2` | 接口调用超过上限 / 令牌失效 | 先 `e10 auth refresh`，仍失败查配额 |
| `-3` | app_key 或 app_secret 无效 | 同 `200005` |
| `100001` | 参数错误 | 用 `e10 api schema` 核对字段名与类型 |
| `900001` | 每秒并发上限 | 降低频率，串行调用 |
| `900002` / `900003` | 免费额度 / 当日额度用尽 | 需在开放平台开通或充值 |
| `9000004` | 账号无接口权限 | 检查应用授权范围 |
| `600001` | 该模块被禁用 | 后台开启对应模块 |

`errcode≠0` 时 CLI 抛 `type=api`，**不要自行猜测原因后改调别的接口**，把接口原文转述给用户。

## 三、连接类

| 现象 | 可能原因 | 检查 |
| --- | --- | --- |
| `enotfound` | 域名写错 / DNS | `baseUrl` 是否为 OA 访问地址（不带 `/api`） |
| `econnrefused` | 端口未开放 | 端口、反向代理、防火墙 |
| `etimedout` | 网络慢或代理 | `E10_TIMEOUT_MS=60000` 后重试一次 |
| 证书错误 | 内网自签证书 | `NODE_EXTRA_CA_CERTS=/path/ca.pem` |
| `non_json_response` | 路径错 / 被网关拦截 / 未登录跳转 | 看返回体前 300 字符；确认是开放平台地址而不是门户页 |
| 401 / 403 | 认证方式与应用不符 | 应用创建时选的认证方式必须与 `authMode` 一致 |

## 四、E9 专项

- E9 业务接口必须带 `userid`，CLI 从 `profile.userId` 或 `e9.userId` 注入；缺失会报 `missing_e9_userId`。
- E9 的 token 有效期通常较短（约 25 分钟），CLI 自动续；报 `e9_applytoken_failed` 先查公钥。
- E9 与 E10 的接口路径不同（E9 多为 `/api/workflow/...`、`/api/hrm/...`），E9 环境不要调 E10 专用接口（如 `/oauth2/*`）。

## 五、排障顺序（固定动作）

1. `e10 --version` → 命令与目录版本
2. `e10 doctor` → 凭据完整性
3. `e10 auth status --check` → 令牌 + 真实接口连通性
4. `e10 api call <op> --dry-run` → 看实际请求地址与参数
5. `e10 api schema <op>` → 核对参数名
6. 仍失败：看 stderr 的 `type/subtype/errcode`，对照上表处置

## 六、不要做的事

- 不要为了「绕过」错误而换域名、换认证方式、手工 curl 同一个接口。
- 不要在未确认的情况下重复执行写操作。
- 不要读取 `~/.e10-mcp` 内部文件来猜测状态。
