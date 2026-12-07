---
name: e10-form
description: 泛微 OA 业务表单（自定义表单/上报数据）：查表单分类、按分类查表单、查表单字段、按表单查数据、按数据ID查详情、新增/修改/删除/回退表单数据、按时间增量拉取变更。用户提到业务表单、上报数据、填报表单、自定义表单、数据同步时使用。
metadata:
  ai.workbuddy.display_name: 泛微业务表单助手
  ai.workbuddy.display_name_en: Weaver Form Assistant
  ai.workbuddy.description_zh: 查询与写入 E9/E10 业务表单：分类、字段、表单数据增删改查、增量同步。
  ai.workbuddy.description_en: Query and write business forms in E9/E10, covering categories, fields, CRUD on form data and incremental sync.
  ai.workbuddy.version: 2.0.0
  ai.workbuddy.author: 泛微网络科技股份有限公司
  ai.workbuddy.requires: '{"bins": ["e10"]}'
  ai.workbuddy.dependencies: '["e10-shared"]'
  ai.workbuddy.cliHelp: e10 commands
---
**开始前必须先读 [`../e10-shared/SKILL.md`](../e10-shared/SKILL.md)**。认证、连接器判据、CLI 独占凭证、输出契约、高风险写确认、安全红线以该文件为准。未登录时走 `e10-connect` 默认授权入口。`--is-connector` 本任务内只判定一次。

# 泛微业务表单助手

## 适用场景

- 「系统里有哪些表单」「这张表单有哪些字段」
- 「把 12 月的报销上报数据拉出来」「某条表单数据详情」
- 「往表单里写一条数据」「批量同步一批数据到表单」

## 任务入口

1. 第一轮并行发起：Read `e10-shared`（若未读）、`e10 memory get --json`（新一轮对话才需要）、读本域 reference。
2. 写操作一律 `e10 api prepare <id> <入参> --json` → 用户确认 → `e10 api apply <id> <同样入参> --continuation <token> --yes --json` → 一次只读回查。
3. 任务结束若有新字段语义，用 `e10 memory extract --msg-list '<对话 JSON>' --json` 保存。

## 命令与接口

| 想做什么 | 命令 | 接口 |
| --- | --- | --- |
| 表单分类 | `e10 form categories` | `form.v2.classify` |
| 分类下的表单 | `e10 api call form.v2.getFormByCategoryId --param id=<分类ID>` | `form.v2.getFormByCategoryId` |
| 表单字段 | `e10 form fields --form-id <表单ID>` | `form.v2.getFieldById` |
| 表单数据（分页） | `e10 form data --form-id <表单ID> --size 20` | `form.v2.getInfoByID` |
| 单条数据详情 | `e10 api call form.v2.queryDataReportById --param id=<数据ID>` | `form.v2.queryDataReportById` |
| 新增数据 | `e10 api call form.v2.create --input ./data.json` | `form.v2.create` |
| 更新数据 | `e10 api call form.v2.update --input ./data.json` | `form.v2.update` |
| 删除数据 | `e10 api call form.v2.delete --param id=<数据ID>` | `form.v2.delete` |
| 增量拉取 | `e10 api call form.v2.queryChangedReportsByFormId --param ...` | `form.v2.queryChangedReportsByFormId` |
| 选项值查询 | `e10 api call formdatareport.v2.getFieldOption --param ...` | `formdatareport.v2.getFieldOption` |

## 典型流程

### 1）摸清结构

```bash
e10 form categories --json                                  # 分类列表
e10 api call form.v2.getFormByCategoryId --param id=<分类ID> --json   # 分类下的表单
e10 form fields --form-id <表单ID> --json                    # 字段定义（名称/类型/是否必填）
```

**字段名要用 `fieldName`（英文标识），不是中文标签。**

### 2）取数据

```bash
e10 form data --form-id <表单ID> --size 20 --json
```

返回 `dataDetails` / `dataList`，每条含 `id`（数据ID）与字段值。时间范围查询用：

```bash
e10 api call form.v2.queryChangedReportsByFormId \
  --param formId=<表单ID> \
  --param startTime=2026-12-01 --param endTime=2026-12-31
```

### 3）写数据（先 dry-run）

```bash
e10 api call form.v2.create --input-json '{
  "formId": 123456789,
  "dataJson": "{\"field1\":\"值\",\"field2\":123}"
}' --dry-run
```

确认后去掉 `--dry-run`。不同表单的 `dataJson`/`dataDetails` 结构不同，**以 `e10 api schema form.v2.create` 与字段定义为准**。

## 注意

1. `dataJson` 是**字符串化的 JSON**（二次转义），不是对象；用 `--input` 文件更不容易出错。
2. 表单数据 ID、表单 ID 都是长数字字符串，按字符串处理。
3. 删除/回退属于写操作，先确认再做。
4. 大批量同步：分批（≤50 条/批），每批后抽查；失败项单独报告。
5. 表单字段的显示名与字段名不一致时，以 `fieldName` 为准。

## Reference

| 主题 | 文件 |
| --- | --- |
| 表单读写细节、dataJson/dataDetails 结构 | [`references/usage.md`](references/usage.md) |
| 全部 22 个表单接口 | [`references/api-form.md`](references/api-form.md) |
