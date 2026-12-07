# 接口速查：meeting（23 个）

> 由 `tools/build-skills.mjs` 从 `catalog/catalog.json`（官方文档 v10.0.2501.01）自动生成，请勿手工修改。
> 调用方式：`e10 api call <接口 id> --input-json '{"参数":"值"}'`；参数细节用 `e10 api schema <接口 id>` 查看。
> 认证参数（access_token / access_name / access_pwd / corpid / secret_key）由 CLI 自动注入，不要传入。

| 接口 id | 方法 | 路径 | 说明 | 主要必填参数 |
| --- | --- | --- | --- | --- |
| `api.calendar.openapi.v1.updateById` | POST | `/api/api/calendar/openapi/v1/updateById` | 修改日程 | id、userId、propertyName、propertyValue |
| `calendar.openapi.v1.batchUpdateAgenda` | POST | `/api/calendar/openapi/v1/batchUpdateAgenda` | 批量修改日程字段 | id、userid（可自动注入）、keyValMap |
| `calendar.openapi.v1.createAgenda` | POST | `/api/calendar/openapi/v1/createAgenda` | 创建日程 | name、creator、manager、startDate、endDate |
| `calendar.openapi.v1.deleteById` | POST | `/api/calendar/openapi/v1/deleteById` | 删除日程 | id、userId |
| `calendar.openapi.v1.queryById` | POST | `/api/calendar/openapi/v1/queryById` | 根据id查询日程 | id、userId |
| `calendar.openapi.v1.queryIndexAgenda` | POST | `/api/calendar/openapi/v1/queryIndexAgenda` | 查询我的日程 | employeeIds、start、end、simpleEmployee |
| `calendar.openapi.v1.querySearchAgenda` | POST | `/api/calendar/openapi/v1/querySearchAgenda` | 获取当前登录人有权限的日程 | userId |
| `calendar.openapi.v1.queryTypes` | POST | `/api/calendar/openapi/v1/queryTypes` | 查询日程类型 | — |
| `calendar.openapi.v1.queryUrgency` | POST | `/api/calendar/openapi/v1/queryUrgency` | 查询日程紧急程度 | — |
| `meeting.meetingOpenApi.addMeeting` | POST | `/api/meeting/meetingOpenApi/addMeeting` | 新建会议 | creator、name、beginDatetime、endDatetime |
| `meeting.meetingOpenApi.cancelMeeting` | POST | `/api/meeting/meetingOpenApi/cancelMeeting` | 取消会议 | creator、id |
| `meeting.meetingOpenApi.changeMeeting` | POST | `/api/meeting/meetingOpenApi/changeMeeting` | 变更会议 | id、creator、name、beginDatetime、endDatetime |
| `meeting.meetingOpenApi.downLoadOrcode` | POST | `/api/meeting/meetingOpenApi/downLoadOrcode` | 下载二维码 | userid（可自动注入）、size、meetingId |
| `meeting.meetingOpenApi.getGatewayNewMeetingPortal` | POST | `/api/meeting/meetingOpenApi/getGatewayNewMeetingPortal` | 获取门户最新会议 | userid（可自动注入） |
| `meeting.meetingOpenApi.getMeetingInfoList` | POST | `/api/meeting/meetingOpenApi/getMeetingInfoList` | 查询会议列表 | userid（可自动注入） |
| `meeting.meetingOpenApi.getQrcode` | POST | `/api/meeting/meetingOpenApi/getQrcode` | 获取二维码 | userid（可自动注入）、size、meetingId |
| `meeting.meetingOpenApi.getRoomUsageEvents` | POST | `/api/meeting/meetingOpenApi/getRoomUsageEvents` | 会议室使用情况（V2） | userid（可自动注入）、start、end |
| `meeting.meetingOpenApi.meetingChkRoom` | POST | `/api/meeting/meetingOpenApi/meetingChkRoom` | 会议室冲突检测 | creator、mtId、address、beginDatetime、endDatetime |
| `room.v2.createRoom` | POST | `/room/v2/createRoom` | 新建会议室 | userid（可自动注入）、name、place、galleryful |
| `room.v2.queryEvents` | POST | `/room/v2/queryEvents` | 会议室使用情况 | userid（可自动注入）、start、end |
| `room.v2.queryRooms` | POST | `/room/v2/queryRooms` | 查询会议室 | userid（可自动注入） |
| `room.v2.softDeleteRoom` | POST | `/room/v2/softDeleteRoom` | 删除会议室 | userid（可自动注入）、id |
| `room.v2.updateRoom` | POST | `/room/v2/updateRoom` | 编辑会议室 | userid（可自动注入）、id、propertyName、propertyValue |
