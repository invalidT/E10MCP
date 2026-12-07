# 接口速查：base（4 个）

> 由 `tools/build-skills.mjs` 从 `catalog/catalog.json`（官方文档 v10.0.2501.01）自动生成，请勿手工修改。
> 调用方式：`e10 api call <接口 id> --input-json '{"参数":"值"}'`；参数细节用 `e10 api schema <接口 id>` 查看。
> 认证参数（access_token / access_name / access_pwd / corpid / secret_key）由 CLI 自动注入，不要传入。

| 接口 id | 方法 | 路径 | 说明 | 主要必填参数 |
| --- | --- | --- | --- | --- |
| `base.checkAccount` | POST | `/api/basicserver/v1/logincheck/checkAccount` | 账号密码校验 | param1、param2 |
| `basicserver.open.mobileOffline` | POST | `/api/basicserver/open/mobileOffline` | 移动端退出登录 | type、account |
| `basicserver.v1.login.findAccount` | POST | `/api/basicserver/v1/login/findAccount` | 获取团队人员账号信息 | userid（可自动注入） |
| `basicserver.v1.login.sysLogout` | POST | `/api/basicserver/v1/login/sysLogout` | pc端退出登录 | type |
