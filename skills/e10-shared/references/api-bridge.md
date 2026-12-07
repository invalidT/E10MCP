# 接口速查：bridge（7 个）

> 由 `tools/build-skills.mjs` 从 `catalog/catalog.json`（官方文档 v10.0.2501.01）自动生成，请勿手工修改。
> 调用方式：`e10 api call <接口 id> --input-json '{"参数":"值"}'`；参数细节用 `e10 api schema <接口 id>` 查看。
> 认证参数（access_token / access_name / access_pwd / corpid / secret_key）由 CLI 自动注入，不要传入。

| 接口 id | 方法 | 路径 | 说明 | 主要必填参数 |
| --- | --- | --- | --- | --- |
| `eb.open.hrm.v1.bindUser` | POST | `/api/eb/open/hrm/v1/bindUser` | 添加用户绑定关系 | corpKey、thirdUserId、oaEmployeeId |
| `eb.open.hrm.v1.getEmployeeIdByThirdUserId` | GET | `/api/eb/open/hrm/v1/getEmployeeIdByThirdUserId` | 根据第三方用户id获取oa用户id | corpKey、thirdUserId |
| `eb.open.hrm.v1.getThirdUserByOaEmployeeId` | GET | `/api/eb/open/hrm/v1/getThirdUserByOaEmployeeId` | 根据oa用户id获取第三方用户信息 | corpKey、oaEmployeeId |
| `eb.open.hrm.v1.getThirdUserByOaEmployeeId#2` | GET | `/api/eb/open/hrm/v1/getThirdUserByOaEmployeeId` | 根据第三方用户id获取oa用户信息 | corpKey、thirdUserId |
| `eb.open.hrm.v1.getThirdUserListByOaEmployeeIdList` | POST | `/api/eb/open/hrm/v1/getThirdUserListByOaEmployeeIdList` | 根据oa用户id列表获取第三方用户信息列表 | corpKey |
| `eb.open.hrm.v1.unBindUser` | POST | `/api/eb/open/hrm/v1/unBindUser` | 删除用户绑定关系 | corpKey、thirdUserId、oaEmployeeId |
| `eb.open.thirdapi.v1.getAccessToken` | GET | `/api/eb/open/thirdapi/v1/getAccessToken` | 获取第三方APP的accessToken | agentKey |
