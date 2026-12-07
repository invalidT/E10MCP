---
name: e10-meeting
description: 泛微 OA 会议与日程：会议室查询与占用情况、新建/变更/取消会议、会议室冲突检测、会议列表与二维码；日程查询、创建、修改、删除、日程类型与紧急程度。用户提到会议室、订会议、日程、约人开会、时间冲突时使用。
metadata:
  ai.workbuddy.display_name: 泛微会议日程助手
  ai.workbuddy.display_name_en: Weaver Meeting & Calendar Assistant
  ai.workbuddy.description_zh: 管理与查询 E9/E10 会议和日程：会议室占用、建会改会取消、冲突检测、日程增删改查。
  ai.workbuddy.description_en: Manage and query meetings and calendars in E9/E10: room availability, create/change/cancel meetings, conflict checks and calendar CRUD.
  ai.workbuddy.version: 2.0.0
  ai.workbuddy.author: 泛微网络科技股份有限公司
  ai.workbuddy.requires: '{"bins": ["e10"]}'
  ai.workbuddy.dependencies: '["e10-shared", "e10-org"]'
  ai.workbuddy.cliHelp: e10 commands
---
**开始前必须先读 [`../e10-shared/SKILL.md`](../e10-shared/SKILL.md)**。认证、连接器判据、CLI 独占凭证、输出契约、高风险写确认、安全红线以该文件为准。未登录时走 `e10-connect` 默认授权入口。`--is-connector` 本任务内只判定一次。

# 泛微会议日程助手

## 适用场景

- 「明天下午 3 点约个会，看哪个会议室有空」
- 「这周的会议列表」「取消我明天的会」
- 「把我的日程拉出来」「新建一个日程提醒」

## 任务入口

1. 第一轮并行发起：Read `e10-shared`（若未读）、`e10 memory get --json`（新一轮对话才需要）、读本域 reference。
2. 建会/改会/建日程属于写操作：`e10 api prepare <id> <入参> --json` → 用户确认 → `e10 api apply ... --continuation <token> --yes --json` → 一次只读回查。

## 会议室

| 需求 | 接口 |
| --- | --- |
| 会议室列表 | `room.v2.queryRooms` |
| 会议室占用情况 | `room.v2.queryEvents` / `meeting.meetingOpenApi.getRoomUsageEvents` |
| 新建/编辑/删除会议室 | `room.v2.createRoom` / `updateRoom` / `softDeleteRoom` |
| 冲突检测 | `meeting.meetingOpenApi.meetingChkRoom` |

## 会议

| 需求 | 接口 |
| --- | --- |
| 新建会议 | `meeting.meetingOpenApi.addMeeting` |
| 会议列表 | `meeting.meetingOpenApi.getMeetingInfoList` |
| 变更会议 | `meeting.meetingOpenApi.changeMeeting` |
| 取消会议 | `meeting.meetingOpenApi.cancelMeeting` |
| 会议二维码 | `meeting.meetingOpenApi.getQrcode` / `downLoadOrcode` |

## 日程

| 需求 | 接口 |
| --- | --- |
| 我的日程 | `calendar.openapi.v1.queryIndexAgenda` |
| 日程详情 | `calendar.openapi.v1.queryById` |
| 创建日程 | `calendar.openapi.v1.createAgenda` |
| 修改日程 | `api.calendar.openapi.v1.updateById` |
| 删除日程 | `calendar.openapi.v1.deleteById` |
| 日程类型 / 紧急程度 | `calendar.openapi.v1.queryTypes` / `queryUrgency` |

## 典型流程：订会议室 + 建会

```bash
# 1) 找会议室
e10 api call room.v2.queryRooms --input-json '{"current":1,"pageSize":20}' --json

# 2) 看该时段是否被占
e10 api call room.v2.queryEvents --input-json '{
  "roomId": "<会议室ID>",
  "beginDate": "2026-12-02 15:00:00",
  "endDate": "2026-12-02 16:00:00"
}' --json

# 3) 冲突检测（可选，双保险）
e10 api call meeting.meetingOpenApi.meetingChkRoom --input-json '{
  "roomId": "<会议室ID>", "beginDatetime": "2026-12-02 15:00:00", "endDatetime": "2026-12-02 16:00:00"
}' --json

# 4) 建会（写操作，先 dry-run）
e10 api call meeting.meetingOpenApi.addMeeting --input-json '{
  "name": "开放平台对接评审",
  "creator": "<发起人ID>",
  "beginDatetime": "2026-12-02 15:00:00",
  "endDatetime": "2026-12-02 16:00:00",
  "address": "<会议室ID>",
  "hrmMembers": ["<参会人ID>"],
  "mtDesc": "评审接口方案"
}' --dry-run
```

## 参数要点

- 时间格式：`yyyy-MM-dd HH:mm:ss`，不要用 ISO 带 T/Z 的格式。
- `creator` / `hrmMembers` 是人员 ID（先 `e10 org search-user` 解析姓名）。
- `address` 传会议室 ID（不是名称）；外部地点用 `customizeAddress`。
- `remindType` / `remindBeforeStart` 控制提醒方式与提前量。

## 注意

1. 建会/取消/改期会**通知所有参会人**，属于对外可见操作，必须确认参与人名单与时间。
2. 时间冲突时先查占用，不要强行创建——系统可能允许重叠，但会造成实际冲突。
3. 日程与会议是两套对象：日程偏个人待办，会议有会议室与参会人。
4. 取消会议要说明是否通知参会人。

## Reference

| 主题 | 文件 |
| --- | --- |
| 会议/日程字段与提醒规则 | [`references/usage.md`](references/usage.md) |
| 全部 23 个会议日程接口 | [`references/api-meeting.md`](references/api-meeting.md) |
