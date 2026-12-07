# 表单读写细节

## 一、三个层次的对象

```text
分类（classify）
  └── 表单（formId）
        ├── 字段定义（fieldName / fieldLabel / type / required）
        └── 数据（dataId，一条上报记录）
```

- 分类 ID → `form.v2.getFormByCategoryId`
- 表单 ID → `form.v2.getFieldById`（字段）、`form.v2.getInfoByID`（数据）
- 数据 ID → `form.v2.queryDataReportById`（详情）

## 二、字段类型与取值

| 字段类型 | 传值形态 |
| --- | --- |
| 单行/多行文本 | 字符串 |
| 数字、金额 | 数字或数字字符串 |
| 日期 | `yyyy-MM-dd` 或 `yyyy-MM-dd HH:mm:ss` |
| 浏览按钮（人员/部门） | ID（人员先 `e10 org search-user`） |
| 选择框/下拉 | 选项值 value（用 `formdatareport.v2.getFieldOption` 查） |
| 明细表 | 数组，元素为子表字段对象 |

## 三、新增：两种写法

### dataJson（字符串化 JSON）

```bash
e10 api call form.v2.create --input-json '{
  "formId": 123456789,
  "dataJson": "{\"title\":\"12月报销\",\"amount\":1200,\"applicant\":\"1001\"}"
}'
```

### dataDetails（结构化，适合明细表）

```bash
e10 api call form.v3.createDataReportByIdVal --input ./payload.json
```

`payload.json` 示例：

```json
{
  "formId": 123456789,
  "dataDetails": [
    { "fieldName": "title", "value": "12月报销" },
    { "fieldName": "amount", "value": 1200 }
  ]
}
```

明细表字段的值是子表数组，结构以官方 `dataDetails（V3）返回值说明` 为准。

## 四、更新 / 删除 / 回退

| 动作 | 接口 | 关键参数 |
| --- | --- | --- |
| 更新 | `form.v2.update` | `id`（数据ID）+ 要改的字段 |
| 删除 | `form.v2.delete` | `id` |
| 回退 | `form.v2.back` | `id` + 回退原因（按 schema） |

更新是**字段级覆盖**：只传要改的字段即可，但涉及明细表时通常需要传整段明细。

## 五、增量同步

```bash
# 某张表单在时间区间内的增删改
e10 api call form.v2.queryChangedReportsByFormId \
  --param formId=<表单ID> --param startTime=2026-12-01 --param endTime=2026-12-31 --json

# 所有表单的变更（注意量大，配合时间窗）
e10 api call form.v2.queryChangedForms --param startTime=2026-12-01 --param endTime=2026-12-02 --json
```

同步策略建议：

1. 记录上次同步时间点，每次只拉区间内的变更；
2. 用数据 ID 做幂等键；
3. 删除用「变更记录里的删除标记」处理，不要反查全量比对。

## 六、错误与排查

| 现象 | 原因 |
| --- | --- |
| `参数错误` | 字段名用了中文标签，或类型不匹配（数字传了字符串带单位） |
| 明细表不生效 | dataDetails 结构层级不对，或缺子表标识 |
| 写成功但看不到 | 数据归属的分类/权限不匹配当前 userid |
| 大批量超时 | 分批，单批 ≤ 50 条 |
