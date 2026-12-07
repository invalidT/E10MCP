# 接口速查：expense（2 个）

> 由 `tools/build-skills.mjs` 从 `catalog/catalog.json`（官方文档 v10.0.2501.01）自动生成，请勿手工修改。
> 调用方式：`e10 api call <接口 id> --input-json '{"参数":"值"}'`；参数细节用 `e10 api schema <接口 id>` 查看。
> 认证参数（access_token / access_name / access_pwd / corpid / secret_key）由 CLI 自动注入，不要传入。

| 接口 id | 方法 | 路径 | 说明 | 主要必填参数 |
| --- | --- | --- | --- | --- |
| `fna.workflow.core.paService.v1.getWorkflowRequest` | GET | `/api/fna/workflow/core/paService/v1/getWorkflowRequest` | 获取流程信息 | userid（可自动注入）、requestId |
| `fna.workflow.core.paService.v1.saveFormData` | POST | `/api/fna/workflow/core/paService/v1/saveFormData` | 保存表单数据 | userid（可自动注入）、requestId、formData |
