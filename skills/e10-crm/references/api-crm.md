# 接口速查：crm（48 个）

> 由 `tools/build-skills.mjs` 从 `catalog/catalog.json`（官方文档 v10.0.2501.01）自动生成，请勿手工修改。
> 调用方式：`e10 api call <接口 id> --input-json '{"参数":"值"}'`；参数细节用 `e10 api schema <接口 id>` 查看。
> 认证参数（access_token / access_name / access_pwd / corpid / secret_key）由 CLI 自动注入，不要传入。

| 接口 id | 方法 | 路径 | 说明 | 主要必填参数 |
| --- | --- | --- | --- | --- |
| `crm.contactRecord` | POST | `/api/crm/v2/employeeComment` | 获取联系客户记录 | userid（可自动注入）、module、permissionType |
| `crm.opportunityComment` | POST | `/api/crm/common/comment/createComment` | 商机新增评论 | comment.targetId、comment.content、comment.module、currentUser.id、currentUser.tenantKey、currentUser.username |
| `crm.v2.addPayment` | POST | `/crm/v2/addPayment` | 订单新建期次、回款、付款、开票 | userid（可自动注入）、module、entity |
| `crm.v2.create` | POST | `/crm/v2/create` | 新增客户 | userid（可自动注入）、module、entity |
| `crm.v2.create.capital` | POST | `/crm/v2/create` | 创建资金 | userid（可自动注入）、module、entity |
| `crm.v2.create.clue` | POST | `/crm/v2/create` | 新增线索 | userid（可自动注入）、module、entity |
| `crm.v2.create.contact` | POST | `/crm/v2/create` | 新增联系人 | userid（可自动注入）、module、entity |
| `crm.v2.create.opportunity` | POST | `/crm/v2/create` | 新增商机 | userid（可自动注入）、module、entity |
| `crm.v2.create.order` | POST | `/crm/v2/create` | 新增订单 | userid（可自动注入）、module、entity |
| `crm.v2.create.product` | POST | `/crm/v2/create` | 新增产品 | userid（可自动注入）、module、entity |
| `crm.v2.delete` | POST | `/crm/v2/delete` | 删除客户 | userid（可自动注入）、module、id |
| `crm.v2.delete.capital` | POST | `/crm/v2/delete` | 删除资金 | userid（可自动注入）、module、id |
| `crm.v2.delete.clue` | POST | `/crm/v2/delete` | 删除线索 | userid（可自动注入）、module、id |
| `crm.v2.delete.contact` | POST | `/crm/v2/delete` | 删除联系人 | userid（可自动注入）、module、id |
| `crm.v2.delete.opportunity` | POST | `/crm/v2/delete` | 删除商机 | userid（可自动注入）、module、id |
| `crm.v2.delete.order` | POST | `/crm/v2/delete` | 删除订单 | userid（可自动注入）、module、id |
| `crm.v2.delete.product` | POST | `/crm/v2/delete` | 删除产品 | userid（可自动注入）、module、id |
| `crm.v2.deletePayment` | POST | `/crm/v2/deletePayment` | 订单删除期次、回款、付款、开票等 | userid（可自动注入）、module、id |
| `crm.v2.divertCapital` | POST | `/crm/v2/divertCapital` | 资金转出 | userid（可自动注入）、entity、capitalAccount |
| `crm.v2.get` | GET | `/crm/v2/get` | 查询客户 | userid（可自动注入）、module、id |
| `crm.v2.get.capital` | GET | `/crm/v2/get` | 查询资金 | userid（可自动注入）、module、id |
| `crm.v2.get.clue` | GET | `/crm/v2/get` | 查询线索 | userid（可自动注入）、module、id |
| `crm.v2.get.contact` | GET | `/crm/v2/get` | 查询联系人 | userid（可自动注入）、module、id |
| `crm.v2.get.opportunity` | GET | `/crm/v2/get` | 查询商机 | userid（可自动注入）、module、id |
| `crm.v2.get.order` | GET | `/crm/v2/get` | 查询订单 | userid（可自动注入）、module、id |
| `crm.v2.get.product` | GET | `/crm/v2/get` | 查询产品 | userid（可自动注入）、module、id |
| `crm.v2.getChanged` | GET | `/crm/v2/getChanged` | 获取增删改的订单 | userid（可自动注入）、module、query |
| `crm.v2.getCustomFields` | GET | `/crm/v2/getCustomFields` | 订单获取自定义表单字段 | userid（可自动注入）、module、formId |
| `crm.v2.getCustomFields.product` | GET | `/crm/v2/getCustomFields` | 产品获取自定义表单字段 | userid（可自动注入）、module、formId |
| `crm.v2.getCustomForms` | GET | `/crm/v2/getCustomForms` | 订单获取自定义表单 | userid（可自动注入）、module |
| `crm.v2.getCustomForms.product` | GET | `/crm/v2/getCustomForms` | 产品获取自定义表单 | userid（可自动注入）、module |
| `crm.v2.getManagingCluePools` | GET | `/crm/v2/getManagingCluePools` | 获取管理的线索池 | userid（可自动注入） |
| `crm.v2.getPayment` | POST | `/crm/v2/getPayment` | 订单查询期次、回款、付款、开票等 | userid（可自动注入）、module、id |
| `crm.v2.rechargeCapital` | POST | `/crm/v2/rechargeCapital` | 资金充值 | userid（可自动注入）、entity |
| `crm.v2.search` | GET | `/crm/v2/search` | 搜索客户 | userid（可自动注入）、module、query |
| `crm.v2.search.capital` | GET | `/crm/v2/search` | 搜索资金 | userid（可自动注入）、module、query |
| `crm.v2.search.clue` | GET | `/crm/v2/search` | 搜索线索 | userid（可自动注入）、module、query |
| `crm.v2.search.contact` | GET | `/crm/v2/search` | 搜索联系人 | userid（可自动注入）、module、query |
| `crm.v2.search.order` | GET | `/crm/v2/search` | 搜索订单 | userid（可自动注入）、module、query |
| `crm.v2.search.product` | GET | `/crm/v2/search` | 搜索产品 | userid（可自动注入）、module、query |
| `crm.v2.searchPayment` | POST | `/crm/v2/searchPayment` | 订单搜索期次、回款、付款、开票等 | userid（可自动注入）、module、query |
| `crm.v2.update` | POST | `/crm/v2/update` | 修改客户 | userid（可自动注入）、module、entity |
| `crm.v2.update.capital` | POST | `/crm/v2/update` | 修改资金 | userid（可自动注入）、module、entity |
| `crm.v2.update.contact` | POST | `/crm/v2/update` | 修改联系人 | userid（可自动注入）、module、entity |
| `crm.v2.update.opportunity` | POST | `/crm/v2/update` | 修改商机 | userid（可自动注入）、module、entity |
| `crm.v2.update.order` | POST | `/crm/v2/update` | 修改订单 | userid（可自动注入）、module、entity |
| `crm.v2.update.product` | POST | `/crm/v2/update` | 修改产品 | userid（可自动注入）、module、entity |
| `crm.v2.updatePayment` | POST | `/crm/v2/updatePayment` | 订单修改期次、回款、付款、开票 | userid（可自动注入）、module、entity |
