# 接口速查：form（22 个）

> 由 `tools/build-skills.mjs` 从 `catalog/catalog.json`（官方文档 v10.0.2501.01）自动生成，请勿手工修改。
> 调用方式：`e10 api call <接口 id> --input-json '{"参数":"值"}'`；参数细节用 `e10 api schema <接口 id>` 查看。
> 认证参数（access_token / access_name / access_pwd / corpid / secret_key）由 CLI 自动注入，不要传入。

| 接口 id | 方法 | 路径 | 说明 | 主要必填参数 |
| --- | --- | --- | --- | --- |
| `form.v2.back` | POST | `/form/v2/back` | 回退表单数据 | userid（可自动注入）、reportId |
| `form.v2.classify` | GET | `/form/v2/classify` | 查询表单分类 | userid（可自动注入） |
| `form.v2.create` | POST | `/form/v2/create` | 新增表单数据 | userid（可自动注入）、formId、datamap |
| `form.v2.createDataReportByJson` | POST | `/form/v2/createDataReportByJson` | 新增表单数据dataJson | userid（可自动注入）、formId、dataJson |
| `form.v2.delete` | POST | `/form/v2/delete` | 删除表单数据 | userid（可自动注入）、reportId |
| `form.v2.getDataInfoByIDAndParam` | POST | `/form/v2/getDataInfoByIDAndParam` | 表单支持动态参数查询（新） | userid（可自动注入）、id、pageNo、pageSize、datamap |
| `form.v2.getFieldById` | GET | `/form/v2/getFieldById` | 根据表单ID查询字段 | userid（可自动注入）、id |
| `form.v2.getFinfishData` | GET | `/form/v2/getFinfishData` | 根据人员ID查询已完成上报数据 | userid（可自动注入） |
| `form.v2.getFormByCategoryId` | GET | `/form/v2/getFormByCategoryId` | 根据分类ID查询表单 | userid（可自动注入）、categoryId |
| `form.v2.getInfoByID` | GET | `/form/v2/getInfoByID` | 根据表单ID查询表单数据 | userid（可自动注入）、id、pageNo、pageSize |
| `form.v2.getInfoByIDAndParam` | GET | `/form/v2/getInfoByIDAndParam` | 表单支持动态参数查询 | userid（可自动注入）、id、pageNo、pageSize、datamap |
| `form.v2.getTodoData` | GET | `/form/v2/getTodoData` | 根据人员ID查询待办上报数据 | userid（可自动注入） |
| `form.v2.queryChangedForms` | GET | `/form/v2/queryChangedForms` | 查询时间范围内所有的增删改表单信息 | userid（可自动注入）、datamap |
| `form.v2.queryChangedFormsByType` | GET | `/form/v2/queryChangedFormsByType` | 根据单个类型查询时间范围内的表单信息 | userid（可自动注入）、type、datamap |
| `form.v2.queryChangedReportsByFormId` | GET | `/form/v2/queryChangedReportsByFormId` | 根据表单id查询时间区间内的增、删、改数据 | userid（可自动注入）、id、datamap |
| `form.v2.queryChangedReportsByType` | GET | `/form/v2/queryChangedReportsByType` | 根据表单id和单个类型查询时间范围内上报数据 | userid（可自动注入）、id、type、datamap |
| `form.v2.queryDataReportById` | GET | `/form/v2/queryDataReportById` | 根据表单数据ID查询表单数据（V2） | userid（可自动注入）、id |
| `form.v2.update` | POST | `/form/v2/update` | 更新表单数据 | userid（可自动注入）、reportId、datamap |
| `form.v3.createDataReportByIdVal` | POST | `/form/v3/createDataReportByIdVal` | 创建上报V3 | userid（可自动注入）、formId、jsonStr |
| `form.v3.queryDataReportById` | GET | `/form/v3/queryDataReportById` | 根据表单数据ID查询表单数据-可返回字段id值（V3） | userid（可自动注入）、id |
| `formdatareport.v2.createDataReportByDataKey` | POST | `/api/formdatareport/v2/createDataReportByDataKey` | 根据dataKey字段创建数据 | userid（可自动注入）、formId、dataMap |
| `formdatareport.v2.getFieldOption` | GET | `/api/formdatareport/v2/getFieldOption` | 查询选项字段值 | userid（可自动注入）、formId |
