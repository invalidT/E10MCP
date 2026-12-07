# 接口速查：project（27 个）

> 由 `tools/build-skills.mjs` 从 `catalog/catalog.json`（官方文档 v10.0.2501.01）自动生成，请勿手工修改。
> 调用方式：`e10 api call <接口 id> --input-json '{"参数":"值"}'`；参数细节用 `e10 api schema <接口 id>` 查看。
> 认证参数（access_token / access_name / access_pwd / corpid / secret_key）由 CLI 自动注入，不要传入。

| 接口 id | 方法 | 路径 | 说明 | 主要必填参数 |
| --- | --- | --- | --- | --- |
| `mainline.v2.create` | POST | `/mainline/v2/create` | 新增项目 | userid（可自动注入）、name |
| `mainline.v2.delete` | POST | `/mainline/v2/delete` | 删除项目 | userid（可自动注入）、id |
| `mainline.v2.info` | GET | `/mainline/v2/info` | 查询项目 | id |
| `mainline.v2.mineInfo` | POST | `/mainline/v2/mineInfo` | 查询我的项目 | userid（可自动注入） |
| `mainline.v2.queryFormInfoByMainlineGroup` | GET | `/mainline/v2/queryFormInfoByMainlineGroup` | 根据项目分类ID查询自定义字段 | groupId |
| `mainline.v2.queryMainlineCategories` | GET | `/mainline/v2/queryMainlineCategories` | 查询项目分类 | — |
| `mainline.v2.queryMainlineRelevances` | POST | `/mainline/v2/queryMainlineRelevances` | 查询项目关联事项 | id、linkModule |
| `mainline.v2.queryMainlines` | POST | `/mainline/v2/queryMainlines` | 查询团队项目 | — |
| `mainline.v2.queryMainlineTasks` | POST | `/mainline/v2/queryMainlineTasks` | 项目查询计划任务 | id、containFinished |
| `mainline.v2.queryUpdateMainlines` | POST | `/mainline/v2/queryUpdateMainlines` | 按更新时间查询团队项目 | startTime、endTime |
| `mainline.v2.update` | POST | `/mainline/v2/update` | 修改项目 | userid（可自动注入）、id、propertyName、propertyValue |
| `project.createTask` | POST | `/api/task/v3/create` | 任务新建接口（支持批量） | userid（可自动注入）、propertyDataList |
| `project.taskStatusList` | POST | `/api/task/v3/status/changeableList` | 任务可变更状态列表查询接口（支持批量） | userid（可自动注入）、propertyDataList、id |
| `project.updateTask` | POST | `/api/task/v3/update` | 任务更新接口（支持批量） | userid（可自动注入）、propertyDataList |
| `task.v2.create` | POST | `/task/v2/create` | 新增任务 | userid（可自动注入）、name、content、group |
| `task.v2.delete` | POST | `/task/v2/delete` | 删除任务 | userid（可自动注入）、id |
| `task.v2.deleteRealWorkingTimes` | POST | `/task/v2/deleteRealWorkingTimes` | 删除工时 | userId、fillRecordIds |
| `task.v2.fillRealWorkingTimes` | POST | `/task/v2/fillRealWorkingTimes` | 新增填报工时 | fillRecords |
| `task.v2.info` | GET | `/task/v2/info` | 查询任务 | id |
| `task.v2.mineInfo` | POST | `/task/v2/mineInfo` | 查询我的任务 | userid（可自动注入） |
| `task.v2.queryFormInfoByTaskType` | GET | `/task/v2/queryFormInfoByTaskType` | 根据任务类型ID查询自定义字段 | taskTypeId |
| `task.v2.queryRealWorkingTimes` | POST | `/task/v2/queryRealWorkingTimes` | 查询团队实际工时 | — |
| `task.v2.queryTasks` | POST | `/task/v2/queryTasks` | 查询团队任务 | — |
| `task.v2.queryTaskTypes` | GET | `/task/v2/queryTaskTypes` | 查询任务类型 | — |
| `task.v2.queryUpdateTasks` | POST | `/task/v2/queryUpdateTasks` | 根据更新时间查询团队任务 | startTime、endTime |
| `task.v2.update` | POST | `/task/v2/update` | 修改任务 | userid（可自动注入）、id、propertyName、propertyValue |
| `task.v2.updateRealWorkingTimes` | POST | `/task/v2/updateRealWorkingTimes` | 修改填报工时 | userId、fillRecords |
