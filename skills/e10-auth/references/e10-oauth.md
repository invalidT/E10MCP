# E10 认证：OAuth2 与四种认证方式

## 一、OAuth2 全流程

```text
GET  {OpenApiOrigin}/oauth2/authorize?corpid=xxx&response_type=code&state=xxx
     → { errcode:"0", code:"5b460013526833939ecbdc1e91250946" }
POST {OpenApiOrigin}/oauth2/access_token   (application/x-www-form-urlencoded)
     app_key=xxx&app_secret=yyy&grant_type=authorization_code&code=zzz
     → { accessToken, refreshToken, expires_in:7200 }
POST {OpenApiOrigin}/oauth2/refresh_token  (application/json)
     {"grant_type":"refresh_token","refresh_token":"..."}
```

有效期：code 10 分钟且一次性；access_token 2 小时；refresh_token 24 小时（过期需重新授权）。

CLI 对应命令：

```bash
e10 auth code                    # 只取 code（调试）
e10 auth token --code <code>     # 用 code 换令牌
e10 auth token --json            # 确保有可用令牌（自动刷新）
e10 auth refresh                 # 强制刷新
```

## 二、四种认证方式的参数形态

| 方式 | 请求参数 | 说明 |
| --- | --- | --- |
| OAuth2（默认） | `access_token` | 2 小时失效，CLI 自动刷新 |
| 无认证 | `access_token`（永久） | 仅创建者可见，**必须**配置 IP 白名单 |
| Http Basic | `access_name` `access_pwd` `corpid`（+`secret_key`） | 密码明文传输 |
| 普通认证 | 同上，`access_pwd` 为 MD5/SHA1 密文 | 支持签名 secret_key |

认证参数既可放 query，也可放 header（下划线转驼峰）：

```text
access_token  → accessToken
access_name   → accessName
access_pwd    → accessPwd
secret_key    → secretKey
corpid        → corpid
```

CLI 默认放 query；需要放 header 时：

```bash
e10 api call org.tree --auth-in header --param pageSize=10
```

> nginx 默认不接受带下划线的 header，用 header 方式时服务端需开启 `underscores_in_headers on`，或使用驼峰形式（CLI 已做转换）。

## 三、人员/部门参数转换（无需先同步组织）

部分接口支持直接传工号、邮箱、手机号、登录名，由开放平台转换：

```text
?userid=工号&userType=JOB_NUM     # userType: JOB_NUM / EMAIL / MOBILE / idNos / loginID / account
?depid=部门编号&deptType=DEPT_CODE  # deptType: DEPT_CODE / DEPT_NAME
```

文件上传类接口不支持转换。

## 四、数据加解密

- 规则：除认证参数外的**所有参数**都要加密；加密值 Base64 后再传；GET 参数还要 URLEncode。
- AES：支持 CBC / ECB / CFB；CBC/ECB 为 PKCS5Padding，CFB 为 NoPadding；CBC 可设偏移量；密钥 16 位。
- RSA：公钥加密请求、私钥解密响应。
- 响应：Base64 decode → 解密 → 得到最终 JSON。

CLI 配置：

```bash
e10 config encrypt --type aes --key 1234567890abcdef --mode ecb --iv ''
e10 config encrypt --type rsa --public-key @./pub.pem --private-key @./pri.pem
```

## 五、常见坑

1. **code 重复使用** → `200004`；重新走一次授权。
2. **corpId 用错租户** → `100007`，多团队环境下容易切错。
3. **应用类型不对**：无认证/Basic/普通认证应用没有 OAuth2 流程，不要调 `/oauth2/authorize`。
4. **服务端时间偏差**会导致 OAuth 流程异常，E9 尤为敏感（±5 分钟内）。
5. Python 调用方注意：`urlencode` 会把空格编成 `+`，E10 使用金蝶中间件解析不了，需要 `.replace('+', '%20')`。
