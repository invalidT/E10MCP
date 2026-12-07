# 接口速查：org（31 个）

> 由 `tools/build-skills.mjs` 从 `catalog/catalog.json`（官方文档 v10.0.2501.01）自动生成，请勿手工修改。
> 调用方式：`e10 api call <接口 id> --input-json '{"参数":"值"}'`；参数细节用 `e10 api schema <接口 id>` 查看。
> 认证参数（access_token / access_name / access_pwd / corpid / secret_key）由 CLI 自动注入，不要传入。

| 接口 id | 方法 | 路径 | 说明 | 主要必填参数 |
| --- | --- | --- | --- | --- |
| `department.v2.create` | POST | `/department/v2/create` | 新增部门 | name、parentId |
| `department.v2.delete` | POST | `/department/v2/delete` | 删除部门 | depid |
| `department.v2.findUpdateDepartment` | POST | `/department/v2/findUpdateDepartment` | 按更新时间查询部门信息 | beginDate、endDate |
| `department.v2.update` | POST | `/department/v2/update` | 修改部门 | depid |
| `grade.v2.list` | GET | `/grade/v2/list` | 获取职级列表（V2） | — |
| `hrm.restful.disableDepartment` | POST | `/api/hrm/restful/disableDepartment` | 停用部门 | id |
| `hrm.restful.enableDepartment` | POST | `/api/hrm/restful/enableDepartment` | 启用部门 | id |
| `hrm.restful.rehireEmployee` | POST | `/api/hrm/restful/rehireEmployee` | 人员返聘 | id |
| `org.allUsers` | GET | `/user/v3/findAllUsers` | 查询所有人员 | — |
| `org.deptGet` | GET | `/department/v2/get` | 查询部门 | depid |
| `org.deptList` | GET | `/department/v2/list` | 查询部门列表 | — |
| `org.deptUsers` | GET | `/user/v3/departmentUsers` | 获取部门成员信息 | depid、status、fetch_child |
| `org.employeeQuery` | POST | `/api/hrm/restful/queryEmployee` | 人员查询-高级搜索 | — |
| `org.syncDept` | POST | `/api/hrm/restful/syncDepartment` | 同步部门 | data、name、parent、dataRule、department |
| `org.syncEmployee` | POST | `/api/hrm/restful/syncEmployee` | 同步人员 | username、department、personnel_status、{fieldId}、dataRule、employee、department |
| `org.syncExtra` | POST | `/api/hrm/restful/syncExtra` | 同步兼职信息 | data、deleted、positionId、superiorId、remark、dataRule、employee、department、dataInited |
| `org.syncPosition` | POST | `/api/hrm/restful/syncPosition` | 同步岗位 | data、name、parent、description、id、position |
| `org.syncSubcompany` | POST | `/api/hrm/restful/syncSubcompany` | 同步分部 | data、name、parent、dataRule、department |
| `org.tree` | POST | `/api/hrm/restful/queryOrg` | 组织查询（含分部、部门）-高级搜索 | — |
| `org.userGet` | GET | `/user/v3/get` | 获取成员信息 | userid（可自动注入） |
| `position.v2.list` | GET | `/position/v2/list` | 查询岗位列表（V2） | — |
| `user.v2.delete` | POST | `/user/v2/delete` | 离职人员 | userid（可自动注入） |
| `user.v2.updateUser` | POST | `/user/v2/updateUser` | 修改人员（V2） | userid（可自动注入） |
| `user.v3.createUser` | POST | `/user/v3/createUser` | 新增人员 | name、mobile、department |
| `user.v3.findAllPermanentlyDeleteUsers` | GET | `/user/v3/findAllPermanentlyDeleteUsers` | 查询所有彻底删除人员id接口（V3） | — |
| `user.v3.findUpdateUser` | GET | `/user/v3/findUpdateUser` | 按更新时间查询人员信息 | beginDate、endDate |
| `user.v3.findUser` | GET | `/user/v3/findUser` | 查询人员 | — |
| `user.v3.findUserByWechatUserId` | GET | `/user/v3/findUserByWechatUserId` | 根据企业微信ID查找人员（V3） | wechatUserId |
| `user.v3.updateUser` | POST | `/user/v3/updateUser` | 修改人员（V3） | optId、userid（可自动注入） |
| `user.v4.createUser` | POST | `/user/v4/createUser` | 新增人员（V4） | userid（可自动注入）、name、mobile、department |
| `user.v4.queryUserInfoFields` | GET | `/user/v4/queryUserInfoFields` | 查询人事档案自定义字段（V4） | — |
