---
name: e10-crm
description: 泛微 OA 客户与销售域：客户、联系人、线索、商机、订单、产品、资金的查询/搜索/新增/修改/删除，订单期次回款开票，联系记录，线索池。用户提到客户、商机、订单、回款、产品、线索、CRM 时使用。
metadata:
  ai.workbuddy.display_name: 泛微CRM助手
  ai.workbuddy.display_name_en: Weaver CRM Assistant
  ai.workbuddy.description_zh: 查询与维护 E9/E10 CRM 数据：客户、联系人、线索、商机、订单回款、产品、资金。
  ai.workbuddy.description_en: Query and maintain CRM data in E9/E10: customers, contacts, leads, opportunities, orders and payments, products, capital.
  ai.workbuddy.version: 2.0.0
  ai.workbuddy.author: 泛微网络科技股份有限公司
  ai.workbuddy.requires: '{"bins": ["e10"]}'
  ai.workbuddy.dependencies: '["e10-shared"]'
  ai.workbuddy.cliHelp: e10 commands
---
**开始前必须先读 [`../e10-shared/SKILL.md`](../e10-shared/SKILL.md)**。认证、连接器判据、CLI 独占凭证、输出契约、高风险写确认、安全红线以该文件为准。未登录时走 `e10-connect` 默认授权入口。`--is-connector` 本任务内只判定一次。

# 泛微 CRM 助手

## 适用场景

- 「查一下泛微这个客户」「有哪些商机」「本月订单回款情况」
- 「新增一个联系人」「把客户负责人改一下」
- 需要按名称模糊检索客户/联系人/商机

## 任务入口

1. 第一轮并行发起：Read `e10-shared`（若未读）、`e10 memory get --json`（新一轮对话才需要）、读本域 reference。
2. 写操作一律 `e10 api prepare <id> <入参> --json` → 用户确认 → `e10 api apply <id> <同样入参> --continuation <token> --yes --json` → 一次只读回查。
3. 任务结束若有新客户/字段语义，用 `e10 memory extract --msg-list '<对话 JSON>' --json` 保存。

## 模块与接口

同一条路径 `/crm/v2/*` 由 `module` 参数区分业务对象，目录里已按对象拆分 id：

| 对象 | module | 搜索 | 详情 | 新增 | 修改 | 删除 |
| --- | --- | --- | --- | --- | --- | --- |
| 客户 | `customer` | `crm.v2.search` | `crm.v2.get` | `crm.v2.create` | `crm.v2.update` | `crm.v2.delete` |
| 联系人 | `contact` | `crm.v2.search.contact` | `crm.v2.get.contact` | `crm.v2.create.contact` | `crm.v2.update.contact` | `crm.v2.delete.contact` |
| 线索 | `clue` | `crm.v2.search.clue` | `crm.v2.get.clue` | `crm.v2.create.clue` | —（文档未提供） | `crm.v2.delete.clue` |
| 商机 | `opportunity` | —（文档未提供搜索） | `crm.v2.get.opportunity` | `crm.v2.create.opportunity` | `crm.v2.update.opportunity` | `crm.v2.delete.opportunity` |
| 订单 | `order` | `crm.v2.search.order` | `crm.v2.get.order` | `crm.v2.create.order` | `crm.v2.update.order` | `crm.v2.delete.order` |
| 产品 | `product` | `crm.v2.search.product` | `crm.v2.get.product` | `crm.v2.create.product` | `crm.v2.update.product` | `crm.v2.delete.product` |
| 资金 | `capital` | `crm.v2.search.capital` | `crm.v2.get.capital` | `crm.v2.create.capital` | `crm.v2.update.capital` | `crm.v2.delete.capital` |

> 目录 id 后缀（`.contact` `.order`）是解析时按中文标题自动消歧的结果，实际请求路径相同，靠请求体里的 `module` 区分——CLI 已经按 id 把 `module` 填好，直接用即可。

## 快捷命令

```bash
e10 crm customers --keyword 泛微 --json
e10 crm contacts --keyword 张三 --json
e10 crm opportunity --id 123456789 --json
```

## 搜索的正确姿势

搜索接口是 `GET /crm/v2/search`，参数 `module` + `query`（结构化条件）：

```bash
e10 api call crm.v2.search --input-json '{
  "module": "customer",
  "query": {
    "pageNo": "1",
    "pageSize": "20",
    "orderPropertyName": "name",
    "asc": "true",
    "conditions": [
      { "propertyName": "name", "compareType": "like", "propertyValue": "泛微" }
    ]
  }
}'
```

`compareType` 常用值：`like`、`eq`、`range`（`2026-11-01 00:00:00~2026-11-30 23:59:59`）、`in`。

## 订单与回款

| 需求 | 接口 |
| --- | --- |
| 订单详情/搜索 | `crm.v2.get.order` / `crm.v2.search.order` |
| 期次、回款、付款、开票 | `crm.v2.addPayment` / `updatePayment` / `getPayment` / `searchPayment` |
| 订单自定义表单字段 | `crm.v2.getCustomForms` / `crm.v2.getCustomFields` |
| 增量变更 | `crm.v2.getChanged` |

```bash
e10 api schema crm.v2.addPayment    # 先看参数再操作
```

## 注意

1. 新增/修改/删除都是**真实生效**的写操作，执行前向用户复述对象与关键字段。
2. 客户/联系人 ID 是长数字字符串，不要转 Number。
3. 金额字段单位以系统配置为准（元/万元），不要自行换算。
4. 线索池、商机评论等接口较少用，需要时查 [`references/api-crm.md`](references/api-crm.md)。
5. CRM 权限按「负责人/共享」控制，查不到不一定是没数据，可能是没权限——如实告知，不要改查别的接口硬凑。

## Reference

| 主题 | 文件 |
| --- | --- |
| CRM 查询条件、字段、写入示例 | [`references/usage.md`](references/usage.md) |
| 全部 48 个 CRM 接口 | [`references/api-crm.md`](references/api-crm.md) |
