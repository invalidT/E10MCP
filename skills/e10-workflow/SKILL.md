---
name: e10-workflow
description: 泛微 E10 流程智能助手：查待办/已办/我发起/全部流程，按标题编号时间紧急程度发起人筛选，看流程详情与签字意见，同意/退回/撤回/强制收回，查流程定义与可发起流程，发起新流程。用户提到待办、审批、流程、报销单、请假单、同意、退回、催办、我发起的流程时使用。
metadata:
  ai.workbuddy.display_name: 泛微E10流程智能助手
  ai.workbuddy.display_name_en: Weaver E10 Workflow Assistant
  ai.workbuddy.description_zh: 查询与处理 E10 流程：待办已办我发起、条件筛选、详情与签字意见、同意退回撤回、流程定义、发起流程。
  ai.workbuddy.description_en: Query and process E10 workflows: todo/done/initiated lists, filtering, details and approval logs, approve/reject/withdraw, definitions and creation.
  ai.workbuddy.version: 2.0.0
  ai.workbuddy.author: 泛微网络科技股份有限公司
  ai.workbuddy.requires: '{"bins": ["e10"]}'
  ai.workbuddy.dependencies: '["e10-shared", "e10-org"]'
  ai.workbuddy.cliHelp: e10 workflow --help
---
**开始前必须先读 [`../e10-shared/SKILL.md`](../e10-shared/SKILL.md)**。
认证、连接器 `--is-connector` 判据、CLI 独占凭证、输出契约、高风险写确认、安全红线以该文件为准。
未登录时走 `e10-connect` 默认授权入口，不要在拿到地址前反复重试业务命令。
`--is-connector` 在本任务内只判定一次，所有命令沿用同一写法；下面示例一律省略该参数。

# 泛微 E10 流程智能助手

## 一、适用场景

- 「我有哪些待办」「今天要审的流程」「我这周提交了什么」
- 「这条流程现在到哪了」「谁审过」「意见是什么」
- 「帮我同意这条」「退回给他」「撤回我提交的」
- 「有哪些流程可以发起」「发起一个请假流程」

人员 / 组织 ID 解析转 `e10-org`；发票、邮件、日程转对应业务技能。

## 二、任务入口（收到任务先做）

按下面两步固定执行，**不要先推理规划、不要通读所有 references**：

1. **第一轮并行发起**（同一条消息里同时发出）：
   - Read `../e10-shared/SKILL.md`（若尚未读）
   - `e10 memory get --json` —— 读业务别名、字段语义、当前身份（新一轮对话或距上次成功读取超过 6 小时才需要；同一任务内不重复读）
   - `e10 workflow defs --json` 仅在需要确定 workflowId 时调用；查询类不需要
   - 查询类只读 [`references/query.md`](references/query.md)；查看/操作类读对应那一份；发起类读 [`references/create.md`](references/create.md)
2. **执行任务**：按「三、选哪个命令」与「四、标准处理链」执行。
3. **任务结束保存记忆**：若本轮出现新的业务别名、字段含义、选项值含义（与已有记忆重复的不算），
   调用 `e10 memory extract --msg-list '<对话 JSON>' --json`，把「用户原话 + 命令返回 + 确认结果」传进去。
   `saved:false` 静默处理，不告知用户、不重试。详见 `docs/CLI.md` 的 memory 章节。

## 三、选哪个命令（意图 → 命令路由表）

| 想做什么 | 命令 | reference |
| --- | --- | --- |
| 待办 / 已办 / 我发起 | `e10 workflow todo --size 10 --json` / `done` / `mine` | [`query.md`](references/query.md) |
| 数量统计 | `e10 workflow todo-count --json` / `done-count` / `mine-count` | [`query.md`](references/query.md) |
| 条件筛选 | `e10 workflow todo --param requestname=报销 --size 10` | [`query.md`](references/query.md) |
| 流程详情 / 签字意见 | `e10 workflow detail <requestId> --json` / `log <requestId> --json` | [`operate.md`](references/operate.md) |
| **同意 / 退回 / 撤回（写）** | `e10 api prepare workflow.approve ...` → 用户确认 → `e10 api apply --continuation <t> --yes` | [`operate.md`](references/operate.md) |
| 流程定义 / 可发起流程 | `e10 workflow defs --name 报销 --json` | [`create.md`](references/create.md) |
| **发起流程（写）** | `e10 api prepare workflow.createV2 ...` → 确认 → `apply` | [`create.md`](references/create.md) |

快捷命令 `workflow approve/reject/withdraw` 仍可用于熟练用户，但**智能体优先用 prepare → apply**，
因为它提供 preview、continuation 防篡改和写不确定保护。

## 四、标准处理链

### 查询类
```bash
e10 workflow todo --size 10 --json
```
返回 `data.dataList[]`，关注 `requestId`、`requestName`、`requestMark`、`creatorName`、`receiveTime`。
按「标题 / 编号 / 发起人 / 接收时间」呈现；超过 10 条先给前 10 条 + 总数。

### 查看类（写操作前必做）
```bash
e10 workflow detail <requestId> --json
e10 workflow log <requestId> --json
```
把「流程标题、编号、发起人、当前节点、历史意见」复述给用户，作为确认依据。

### 单条写操作（prepare → apply）
```bash
# 1) 预览，不发送
e10 api prepare workflow.approve --param requestId=<id> --param remark=同意 --json
# 2) 把 preview 的 target / changes / 风险复述给用户，等待明确确认
# 3) 确认后执行
e10 api apply workflow.approve --param requestId=<id> --param remark=同意 \
  --continuation <prepare返回的continuation> --yes --json
# 4) 只做一次只读回查
e10 workflow detail <requestId> --json
```
`continuation` 绑定入参指纹与上下文，入参或身份变化会拒绝执行；有效期 5 分钟，过期需重新 prepare。

### 批量写操作
先只读算出范围与条数，向用户报「范围 + 条数」，确认后逐条 prepare → apply；
中途任何一条失败即停止，不继续批量提交。

## 五、渲染规则

- 列表：按「标题 / 编号 / 发起人 / 接收时间」列清单，不贴原始 JSON；超过 10 条给前 10 + 总数。
- 详情：复述标题、编号、发起人、当前节点、关键意见。
- 写操作结果：说明成功与否、流程编号、当前节点；若 CLI 返回 `renderMarkdown` 则原样输出。
- 全程中文，技术字段名保留原文；不输出令牌、凭据、内部 ID 以外的敏感信息。

## 六、错误处置

- `type=auth` → 令牌问题，按 `e10-connect` 重新授权后**只重放一次**。
- `type=api` + errcode 非 0 → 原样转述（如「流程已被处理」「无该节点权限」），不要换接口绕。
- `confirmation_required` / `continuation_*` → 回到 prepare 重新走确认流程，不手工构造 continuation。
- 写操作返回 `write_uncertain` / 超时 / 网络中断 → **禁止重试**，改用 `workflow detail` 只读核对当前状态并如实告知。

## 状态与字段速查

| 字段 | 含义 |
| --- | --- |
| `flowStatusList` | 0 草稿、1 审批中、2 已退回、3 正常归档、4 强制结束、5 已作废、6 待提交、7 暂停、8 撤销、-99 已删除 |
| `requestlevel` | 0 正常、1 重要、2 紧急 |
| `mergeShow` | 主次账号是否合并显示（CLI 默认 true） |
| `requestId` | 流程实例 ID，所有操作的主键，**字符串处理** |

## Reference

| 主题 | 文件 |
| --- | --- |
| 查询条件、时间枚举、分组统计、分页 | [`references/query.md`](references/query.md) |
| 同意/退回/撤回/加签/转办等操作细节 | [`references/operate.md`](references/operate.md) |
| 发起流程：workflowId、表单字段、isnextflow | [`references/create.md`](references/create.md) |
| 全部 105 个流程接口 | [`references/api-workflow.md`](references/api-workflow.md) |
