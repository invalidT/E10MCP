# CRM 查询与写入

## 一、搜索条件结构

```json
{
  "module": "customer",
  "query": {
    "pageNo": "1",
    "pageSize": "20",
    "orderPropertyName": "updateTime",
    "asc": "false",
    "conditions": [
      { "propertyName": "name", "compareType": "like", "propertyValue": "泛微" },
      { "propertyName": "createTime", "compareType": "range", "propertyValue": "2026-11-01 00:00:00~2026-11-30 23:59:59" }
    ]
  }
}
```

- `properties` 里的字段名是 CRM 的**字段标识**，各租户自定义字段不同；先用 `get` 拉一条看返回的 key。
- `pageNo`/`pageSize` 传字符串更稳妥（部分版本按字符串解析）。

## 二、常用字段

| 对象 | 常见字段 |
| --- | --- |
| 客户 | `name`、`industry`、`level`、`owner`、`createTime`、`updateTime` |
| 联系人 | `name`、`customerId`、`mobile`、`email`、`position` |
| 商机 | `name`、`customerId`、`amount`、`stage`、`expectSignDate` |
| 订单 | `orderNo`、`customerId`、`amount`、`signDate`、`status` |
| 产品 | `name`、`code`、`price`、`unit` |

> 以上为常见值，具体以实际返回为准，**不要假设字段一定存在**。

## 三、详情 / 新增 / 修改

```bash
# 详情
e10 api call crm.v2.get --param module=customer --param id=123456789 --json

# 新增客户（字段按 schema 与自定义表单）
e10 api call crm.v2.create --input-json '{"module":"customer","name":"测试客户","industry":"制造业"}'

# 修改
e10 api call crm.v2.update --input-json '{"module":"customer","id":"123456789","level":"A"}'
```

写操作前：`e10 api schema crm.v2.create.customer` 看必填项；不确定的字段不要猜，先拉一条同类数据做参照。

## 四、自定义表单字段

CRM 各对象支持自定义字段，取值前先查定义：

```bash
e10 api call crm.v2.getCustomForms --param module=customer --json
e10 api call crm.v2.getCustomFields --param module=customer --param formId=<表单ID> --json
```

## 五、订单回款

```bash
# 查询期次/回款
e10 api call crm.v2.getPayment --input-json '{"orderId":"123456789"}' --json

# 新增回款
e10 api call crm.v2.addPayment --input-json '{"orderId":"123456789","amount":10000,"paymentDate":"2026-12-01"}' --dry-run
```

回款涉及财务数据，**必须**向用户确认金额、日期、币种后再执行。

## 六、增量同步

```bash
e10 api call crm.v2.getChanged --param module=customer --param startTime=2026-12-01 --param endTime=2026-12-02 --json
```

按 `id` 幂等，按 `updateTime` 排序增量拉取。

## 七、常见问题

| 现象 | 原因 |
| --- | --- |
| 搜不到但系统里有 | 条件字段名不对，或 `pageNo` 从 0 开始（应为 1） |
| 返回字段缺失 | 字段被设为「详情可见、列表不可见」，用 `get` 单条取 |
| 新增报必填缺失 | 自定义表单有必填项，先查 `getCustomFields` |
| 金额差 100 倍 | 单位是分/万元，按系统配置换算 |
