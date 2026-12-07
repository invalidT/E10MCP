# 会议与日程字段说明

## 一、会议（addMeeting）

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `name` | 是 | 会议主题 |
| `creator` | 是 | 发起人 ID |
| `beginDatetime` / `endDatetime` | 是 | `yyyy-MM-dd HH:mm:ss` |
| `address` | 否 | 会议室 ID |
| `customizeAddress` | 否 | 自定义地点（无会议室时） |
| `hrmMembers` | 否 | 内部参会人 ID 数组 |
| `orgMembers` | 否 | 按部门/分部参会 |
| `contacter` | 否 | 联系人（外部） |
| `mtDesc` | 否 | 会议说明 |
| `remindType` | 否 | 提醒方式 |
| `remindBeforeStart` | 否 | 会前提醒（分钟） |

## 二、会议室

| 字段 | 说明 |
| --- | --- |
| `id` | 会议室 ID |
| `name` | 名称 |
| `capacity` | 容纳人数 |
| `location` / `address` | 位置 |
| `status` | 启用状态 |

查询占用：

```bash
e10 api call room.v2.queryEvents --input-json '{"roomId":"123","beginDate":"2026-12-02 00:00:00","endDate":"2026-12-02 23:59:59"}'
```

返回该时段的事件列表；为空表示空闲。

## 三、日程（createAgenda）

| 字段 | 说明 |
| --- | --- |
| `title` / `subject` | 日程标题 |
| `beginTime` / `endTime` | 起止时间 |
| `type` | 日程类型（`calendar.openapi.v1.queryTypes` 查） |
| `urgency` | 紧急程度（`queryUrgency` 查） |
| `content` | 内容/备注 |
| `employeeIds` | 参与人 |

`queryIndexAgenda` 必须传 `employeeIds`、`start`、`end`、`simpleEmployee`（简单人员标识），否则报参数错。

## 四、时间与时区

- 全链路用 `yyyy-MM-dd HH:mm:ss`，服务端按系统时区解释。
- 跨天会议要保证 `endDatetime` 正确落在次日。
- 不要在同一个请求里混用毫秒时间戳与字符串。

## 五、常见问题

| 现象 | 原因 |
| --- | --- |
| 建会报「时间格式错误」 | 用了 `2026-12-02T15:00:00Z` |
| 会议室占用查询为空但实际有人用 | 查询区间没覆盖到，或该会议未绑定会议室 |
| 参会人收不到通知 | 参会人 ID 不属于该团队，或通知策略关闭 |
| 日程查不到 | `queryIndexAgenda` 缺 `simpleEmployee` 等必填项 |

## 六、合规

会议通知会推送给所有参会人，属于**对外可见**操作：

1. 建会/改期/取消前复述「主题 + 时间 + 地点 + 参会人」；
2. 参会人名单由用户提供或确认，不要自行扩大范围；
3. 取消会议默认通知参会人，需向用户说明。
