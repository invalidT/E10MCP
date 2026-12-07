---
name: e10-message
description: 泛微 OA 消息与通知：发送应用消息（带卡片跳转）、删除/标记消息、待办接口、关注列表、通知公告查询、内部邮件发送、营销短信。用户提到发消息、通知、提醒某人、公告、内部邮件时使用。
metadata:
  ai.workbuddy.display_name: 泛微消息通知助手
  ai.workbuddy.display_name_en: Weaver Messaging Assistant
  ai.workbuddy.description_zh: 发送与查询 E9/E10 消息：应用消息、标记/删除、待办提醒、公告、内部邮件。
  ai.workbuddy.description_en: Send and query messages in E9/E10: app messages, mark/delete, todo reminders, announcements and internal mail.
  ai.workbuddy.version: 2.0.0
  ai.workbuddy.author: 泛微网络科技股份有限公司
  ai.workbuddy.requires: '{"bins": ["e10"]}'
  ai.workbuddy.dependencies: '["e10-shared", "e10-org"]'
  ai.workbuddy.cliHelp: e10 commands
---
**开始前必须先读 [`../e10-shared/SKILL.md`](../e10-shared/SKILL.md)**。认证、连接器判据、CLI 独占凭证、输出契约、高风险写确认、安全红线以该文件为准。未登录时走 `e10-connect` 默认授权入口。`--is-connector` 本任务内只判定一次。发消息属于**对外可见**的写操作，必须确认接收人与内容。

# 泛微消息通知助手

## 适用场景

- 「发个消息提醒张三审批」「把这个流程推送给他」
- 「有哪些公告」「我的关注列表」「待办接口」
- 「发一封内部邮件」

## 任务入口

1. 第一轮并行发起：Read `e10-shared`（若未读）、`e10 memory get --json`（新一轮对话才需要）、读本域 reference。
2. 发消息/邮件属于对外可见写操作：先复述接收人与内容 → 用户确认 → `e10 api prepare` → `apply` → 一次只读回查。

## 接口一览

| 需求 | 接口 |
| --- | --- |
| 发送应用消息 | `message.send`（`/api/mc/msg/sendMsg`） |
| 标记消息已读/未读 | `message.mark` |
| 删除消息 | `mc.msg.deleteMsg` |
| 待办接口（消息中心） | `message.waitList` |
| 关注列表 | `my.watch.queryAllWatch` |
| 批量关注 / 取消关注 | `my.watch.batchAddWatch` / `batchCancelWatch` |
| 通知公告 | `message.placards` |
| 内部邮件 | `mail.send` |
| 营销短信 | `mc.msg.sendMarketingSms` |

## 发送消息

`sendMsg` 的参数是**嵌套结构**（表里的 `sender.workCode` 是嵌套字段的写法），必须传真正的嵌套 JSON：

```bash
e10 api call message.send --input-json '{
  "title": "待办提醒",
  "text": "您有一条差旅报销待审批，请及时处理",
  "sender": { "tenantKey": "all_teams", "employeeId": 10000, "name": "智能助手" },
  "recivers": [ { "employeeId": 10001, "name": "张三" } ],
  "eventId": 8,
  "moduleId": 111,
  "entity": {
    "id": "847719101440745472",
    "name": "差旅报销-张三",
    "pcUrl": "https://oa.example.com/spa/workflow/static4form/index.html#/main/workflow/req?requestid=847719101440745472"
  }
}' --dry-run
```

要点：

| 字段 | 说明 |
| --- | --- |
| `sender` | 发送人：`tenantKey`（团队标识）、`employeeId`、`name`；不确定 tenantKey 时先查一条历史消息或用 `all_teams` |
| `recivers` | 数组，元素为 `{ employeeId, name }`；人员 ID 用 `e10 org search-user` 解析 |
| `eventId` / `moduleId` | 消息分类标识，沿用系统既有值（可参考历史消息） |
| `entity` | 可点击跳转的事项卡片，`pcUrl` 指向 OA 页面 |
| `text` / `title` | 必填 |

**发送前必须**把「接收人、标题、内容」复述给用户确认；群发时确认名单与人数。

## 通知公告

```bash
e10 api call message.placards --param current=1 --param pageSize=10 --json
```

返回标题、发布时间、正文摘要。需要全文时按返回的 id 查详情（见速查表）。

## 内部邮件

```bash
e10 api schema mail.send
e10 api call mail.send --input-json '{"to":["1001"],"subject":"月度汇总","content":"..."}' --dry-run
```

邮件是**对外发送**行为，务必确认收件人、主题、正文，且不要在正文里放敏感数据。

## 注意

1. 嵌套参数不要写成 `"sender.employeeId": 10000`，那是文档表格的展示形式。
2. 消息发送成功不代表对方已读；需要回执时说明「已投递」而非「已读」。
3. 群发上限与频率限制由系统控制，`900001` 表示并发超限，串行发送。
4. 短信接口涉及费用，非明确要求不要调用。

## Reference

| 主题 | 文件 |
| --- | --- |
| 消息结构、事件类型、常见问题 | [`references/usage.md`](references/usage.md) |
| 全部 10 个消息接口 | [`references/api-message.md`](references/api-message.md) |
