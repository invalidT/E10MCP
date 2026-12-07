# 接口速查：sso（3 个）

> 由 `tools/build-skills.mjs` 从 `catalog/catalog.json`（官方文档 v10.0.2501.01）自动生成，请勿手工修改。
> 调用方式：`e10 api call <接口 id> --input-json '{"参数":"值"}'`；参数细节用 `e10 api schema <接口 id>` 查看。
> 认证参数（access_token / access_name / access_pwd / corpid / secret_key）由 CLI 自动注入，不要传入。

| 接口 id | 方法 | 路径 | 说明 | 主要必填参数 |
| --- | --- | --- | --- | --- |
| `oauth2.get_logintoken` | POST | `/oauth2/get_logintoken` | 获取本系统令牌 | app_key、app_security、account |
| `oauth2.getUserInfo` | POST | `/oauth2/getUserInfo` | 免登第三方-根据本系统token查询用户 | eteams_token |
| `sso.thirdAuth` | GET | `/api/bs/open/auth/third` | 开放平台免登套件 | app_key、redirect_uri |
