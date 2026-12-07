# 接口速查：ebuilder（22 个）

> 由 `tools/build-skills.mjs` 从 `catalog/catalog.json`（官方文档 v10.0.2501.01）自动生成，请勿手工修改。
> 调用方式：`e10 api call <接口 id> --input-json '{"参数":"值"}'`；参数细节用 `e10 api schema <接口 id>` 查看。
> 认证参数（access_token / access_name / access_pwd / corpid / secret_key）由 CLI 自动注入，不要传入。

| 接口 id | 方法 | 路径 | 说明 | 主要必填参数 |
| --- | --- | --- | --- | --- |
| `ebuilder.coms.chart.getData` | POST | `/api/ebuilder/coms/chart/getData` | 获取图表数据 | userid（可自动注入）、pageId、compId |
| `ebuilder.coms.common.getConfig` | GET | `/api/ebuilder/coms/common/getConfig` | 获取组件配置 | userid（可自动注入）、pageId、compId |
| `ebuilder.coms.list.getData` | POST | `/api/ebuilder/coms/list/getData` | 获取列表数据 | userid（可自动注入）、pageId、compId |
| `ebuilder.coms.navmenu.getData` | POST | `/api/ebuilder/coms/navmenu/getData` | 获取导航菜单数据 | userid（可自动注入）、pageId、compId |
| `ebuilder.coms.slide.getData` | POST | `/api/ebuilder/coms/slide/getData` | 获取幻灯片数据 | userid（可自动注入）、pageId、compId |
| `ebuilder.form.dataset.v1.deleteData` | POST | `/api/ebuilder/form/dataset/v1/deleteData` | 表单数据删除 | userid（可自动注入）、datajson |
| `ebuilder.form.dataset.v1.getAllData` | POST | `/api/ebuilder/form/dataset/v1/getAllData` | 获取分页数据 | userid（可自动注入）、datajson |
| `ebuilder.form.dataset.v1.getAllDataCount` | POST | `/api/ebuilder/form/dataset/v1/getAllDataCount` | 获取表单数据总数 | userid（可自动注入）、objId |
| `ebuilder.form.dataset.v1.getDataById` | POST | `/api/ebuilder/form/dataset/v1/getDataById` | 根据数据ID获取表单数据 | userid（可自动注入）、datajson |
| `ebuilder.form.dataset.v1.getDetail` | POST | `/api/ebuilder/form/dataset/v1/getDetail` | 数据权限校验 | userid（可自动注入）、dataId、objId |
| `ebuilder.form.dataset.v1.getFields` | POST | `/api/ebuilder/form/dataset/v1/getFields` | 获取表单字段信息 | userid（可自动注入）、objId |
| `ebuilder.form.dataset.v1.saveFormData` | POST | `/api/ebuilder/form/dataset/v1/saveFormData` | 表单数据保存 | userid（可自动注入）、datajson |
| `ebuilder.form.dataset.v2.deleteData` | POST | `/api/ebuilder/form/dataset/v2/deleteData` | 删除表单数据 | userid（可自动注入）、datajson |
| `ebuilder.form.dataset.v2.getAllData` | POST | `/api/ebuilder/form/dataset/v2/getAllData` | 获取分页数据 | userid（可自动注入）、datajson |
| `ebuilder.form.dataset.v2.getAllDataCount` | POST | `/api/ebuilder/form/dataset/v2/getAllDataCount` | 获取数据总数 | userid（可自动注入）、datajson |
| `ebuilder.form.dataset.v2.getDataById` | POST | `/api/ebuilder/form/dataset/v2/getDataById` | 获取数据详情 | userid（可自动注入）、datajson |
| `ebuilder.form.dataset.v2.saveFormData` | POST | `/api/ebuilder/form/dataset/v2/saveFormData` | 新建表单数据 | userid（可自动注入）、datajson |
| `ebuilder.form.dataset.v2.updateFormData` | POST | `/api/ebuilder/form/dataset/v2/updateFormData` | 修改表单数据 | userid（可自动注入）、datajson |
| `ebuilder.form.formcfg.list.listFilter.v1.getSearchFilters` | POST | `/api/ebuilder/form/formcfg/list/listFilter/v1/getSearchFilters` | 获取表格筛选条件 | userid（可自动注入）、listId |
| `ebuilder.form.formcfg.list.permission.v1.getList` | POST | `/api/ebuilder/form/formcfg/list/permission/v1/getList` | 获取表格查看权限 | userid（可自动注入）、listId |
| `ebuilder.form.formcfg.list.v1.getListDatas` | POST | `/api/ebuilder/form/formcfg/list/v1/getListDatas` | 获取表格显示字段 | userid（可自动注入）、listId |
| `ebuilder.form.formcfg.list.v1.listInit` | POST | `/api/ebuilder/form/formcfg/list/v1/listInit` | 获取表格基本信息 | userid（可自动注入）、listId |
