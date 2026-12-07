# E9 认证：appid + RSA 签名

## 一、机制

E9 没有 OAuth2，用「应用 appid + 应用公钥」签出一段密文换取 token：

```text
timestamp = 当前毫秒时间戳
secret    = Base64( RSA_PKCS1_加密( "appid timestamp", spk公钥 ) )
POST {base}/api/ec/dev/auth/applytoken
     参数：appid、time（部分版本为 timestamp）、secret
     → { "status": true, "token": "...", "secrettoken": "..." }
```

业务调用：

```text
POST {base}/api/workflow/paService/getWorkflowRequest
headers: token: <token>
         userid: <人员ID>
```

CLI 已封装：header 同时携带 `token`、`userid`、`appid`；token 默认缓存 25 分钟（`e9.tokenTtl` 可调）。

## 二、配置

```bash
e10 config init --profile e9prod --system e9 \
  --base-url https://oa9.example.com \
  --appid <appid> \
  --spk "-----BEGIN PUBLIC KEY-----..." \
  --userid <人员ID>
```

- `--spk` 支持直接粘贴（Base64 或 PEM），也支持 `@文件路径`。
- 公钥来自 E9 后台：系统管理 → 集成中心 → 开放平台 → 注册应用 → 生成的「公钥 / appsecret」。
- `userid` 是 E9 的人员 ID（不是登录名），业务接口按人鉴权，必须配置。

## 三、验证

```bash
e10 auth token --profile e9prod --reveal   # 只看令牌是否拿到
e10 auth status --profile e9prod --check   # 调一次组织查询
e10 api call workflow.todo --profile e9prod --param pageNo=1 --param pageSize=5
```

## 四、失败原因

| 现象 | 原因 |
| --- | --- |
| `status:false` + `appid不存在` | appid 错，或应用未启用 |
| `签名解密失败` | 公钥不是该应用的，或 Base64 被截断 |
| 401 | 服务器 IP 不在白名单 |
| 业务接口 401 | 缺 `userid` 头，或 userid 无该流程权限 |
| 令牌很快失效 | E9 token 有效期短，属正常，CLI 会自动重取 |

## 五、E9 与 E10 接口不要混用

- E9 路径多为 `/api/workflow/paService/...`、`/api/hrm/...`，与 E10 的 `/api/workflow/core/paService/v1/...` 不同。
- E9 没有 `/oauth2/*`、没有 `/department/v2/*`；E10 没有 `/api/ec/dev/auth/applytoken`。
- 同一份技能里，先确认 `e10 auth status` 输出的 system 字段再选接口。
