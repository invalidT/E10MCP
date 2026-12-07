---
name: e10-workflow
description: 泛微 OA 流程智能助手：查待办/已办/我发起/全部流程，按标题编号时间紧急程度发起人筛选，看流程详情与签字意见，同意/退回/撤回/强制收回，查流程定义与可发起流程，发起新流程。用户提到待办、审批、流程、报销单、请假单、同意、退回、催办、我发起的流程时使用。
metadata:
  ai.workbuddy.display_name: 泛微流程智能助手
  ai.workbuddy.display_name_en: Weaver Workflow Assistant
  ai.workbuddy.description_zh: 查询与处理 E9/E10 流程：待办已办我发起、条件筛选、详情与签字意见、同意退回撤回、流程定义、发起流程。
  ai.workbuddy.description_en: Query and process workflows in E9/E10: todo/done/initiated lists, filtering, details and approval logs, approve/reject/withdraw, definitions and creation.
  ai.workbuddy.version: 1.0.0
  ai.workbuddy.author: 泛微网络科技股份有限公司
  ai.workbuddy.requires: '{"bins": ["e10"]}'
  ai.workbuddy.dependencies: '["e10-shared", "e10-org"]'
---
**开始前先读 [`../e10-shared/SKILL.md`](../e10-shared/SKILL.md)**（输出契约、写操作确认、安全规则）。

# 泛微流程智能助手

## 适用场景

- 「我有哪些待办」「今天要审的流程」「我这周提交了什么」
- 「这条流程现在到哪了」「谁审过」「意见是什么」
- 「帮我同意这条」「退回给他」「撤回我提交的」
- 「有哪些流程可以发起」「发起一个请假流程」

## 命令一览

| 想做什么 | 命令 | 接口 |
| --- | --- | --- |
| 待办列表 | `e10 workflow todo --size 10` | `workflow.todo` |
| 已办列表 | `e10 workflow done --size 10` | `workflow.done` |
| 我发起的 | `e10 workflow mine --size 10` | `workflow.mine` |
| 数量统计 | `e10 workflow todo-count` / `done-count` / `mine-count` | `workflow.todoCount` 等 |
| 流程详情 | `e10 workflow detail <requestId>` | `workflow.detail` |
| 签字意见 | `e10 workflow log <requestId>` | `workflow.log` |
| 同意 | `e10 workflow approve <requestId> --remark 同意` | `workflow.approve` |
| 退回 | `e10 workflow reject <requestId> --remark 意见` | `workflow.reject` |
| 撤回 | `e10 workflow withdraw <requestId>` | `workflow.withdraw` |
| 流程定义 | `e10 workflow defs --name 报销` | `workflow.defList` |
| 发起流程 | `e10 api call workflow.createV2 --input ./payload.json` | `workflow.createV2` |

## 标准处理链

### 1）查待办（默认动作）

```bash
e10 workflow todo --size 10 --json
```

返回 `data.dataList[]`，每条至少关注：`requestId`、`requestName`、`requestMark`（编号）、`creatorName`、`receiveTime`。

**呈现给用户时**：按「标题 / 编号 / 发起人 / 接收时间」列成清单，不要贴原 JSON；超过 10 条先给前 10 条 + 总数。

### 2）按条件筛选

```bash
e10 workflow todo --param requestname=报销 --size 10
e10 workflow todo --param workflowid=757931435795800064 --size 10
e10 workflow todo --param requestlevel=2 --size 10          # 0 正常 1 重要 2 紧急
e10 workflow todo --param flowStatusList=[1,2] --size 10    # 1 审批中 2 已退回
```

时间条件用枚举（`CURRENT_WEEK`、`CURRENT_MONTH`）或自定义区间，详见 [`references/query.md`](references/query.md)。

### 3）看详情再动手（写操作前必做）

```bash
e10 workflow detail 847719101440745472 --json
e10 workflow log 847719101440745472 --json
```

把「流程标题、编号、发起人、当前节点、历史意见」复述给用户，作为确认依据。

### 4）同意 / 退回

```bash
# 同意
e10 workflow approve 847719101440745472 --remark 同意 --json

# 退回（RejectToType：0 自由退回、1 逐级退回、2 指定范围、3 按出口；不传用后台默认）
e10 workflow reject 847719101440745472 --remark "发票抬头有误，请修改" --to-type 1 --json
```

**执行前必须**：用一句话说清「同意/退回了哪条流程、意见是什么、影响是什么」，等用户明确同意。

### 5）发起流程

发起比查询复杂，需要先确定 `workflowId` 与表单字段：

```bash
e10 workflow defs --name 请假 --json                 # 找到 workflowId
e10 api schema workflow.createV2                     # 看参数
e10 api call workflow.createV2 --input '{"workflowId":123,"requestname":"请假-张三-12月","isnextflow":1,"formdata":{...}}' --dry-run
```

完整规则见 [`references/create.md`](references/create.md)。

## 状态与字段速查

| 字段 | 含义 |
| --- | --- |
| `flowStatusList` | 0 草稿、1 审批中、2 已退回、3 正常归档、4 强制结束、5 已作废、6 待提交、7 暂停、8 撤销、-99 已删除 |
| `requestlevel` | 0 正常、1 重要、2 紧急 |
| `mergeShow` | 主次账号是否合并显示（CLI 默认 true） |
| `requestId` | 流程实例 ID，所有操作的主键，**字符串处理** |

## 错误处置

- `type=auth` → 令牌问题，按 `e10-auth` 重新授权后**只重放一次**。
- `type=api` + errcode 非 0 → 原样转述（如「流程已被处理」「无该节点权限」），不要换接口绕。
- 写操作超时/网络中断 → **禁止重试**，改用 `workflow detail` 只读核对当前状态。

## Reference

| 主题 | 文件 |
| --- | --- |
| 查询条件、时间枚举、分组统计、分页 | [`references/query.md`](references/query.md) |
| 同意/退回/撤回/加签/转办等操作细节 | [`references/operate.md`](references/operate.md) |
| 发起流程：workflowId、表单字段、isnextflow | [`references/create.md`](references/create.md) |
| 全部 105 个流程接口 | [`references/api-workflow.md`](references/api-workflow.md) |
