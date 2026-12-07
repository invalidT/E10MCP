# 接口速查：attend（23 个）

> 由 `tools/build-skills.mjs` 从 `catalog/catalog.json`（官方文档 v10.0.2501.01）自动生成，请勿手工修改。
> 调用方式：`e10 api call <接口 id> --input-json '{"参数":"值"}'`；参数细节用 `e10 api schema <接口 id>` 查看。
> 认证参数（access_token / access_name / access_pwd / corpid / secret_key）由 CLI 自动注入，不要传入。

| 接口 id | 方法 | 路径 | 说明 | 主要必填参数 |
| --- | --- | --- | --- | --- |
| `attend.check` | POST | `/api/attend/web/open/check` | 考勤签到签退（返回签到时间地点） | userid（可自动注入） |
| `attend.saveFlow` | POST | `/api/generic/invoke/attend/saveFlowData` | 考勤流程保存 | simpleEmployee、flowSettingTypeId、bizType、bizId、createTime、params |
| `attend.signIn` | POST | `/api/attend/web/open/getSignInData` | 签到接口查询 | userid（可自动注入） |
| `attend.signOut` | POST | `/api/attend/web/open/getSignOutData` | 签退接口查询 | userid（可自动注入） |
| `attend.v2.check` | POST | `/attend/v2/check` | 考勤签到签退 | userid（可自动注入） |
| `attend.v2.getAbsence` | POST | `/attend/v2/getAbsence` | 查询缺勤明细 | userIds、startDate、endDate |
| `attend.v2.getAbsenteeism` | POST | `/attend/v2/getAbsenteeism` | 查询旷工日期 | userIds、startDate、endDate |
| `attend.v2.getAppeals` | POST | `/attend/v2/getAppeals` | 查询申诉明细 | userIds、startDate、endDate |
| `attend.v2.getBusinessTrip` | POST | `/attend/v2/getBusinessTrip` | 查询出差明细 | userIds、startDate、endDate |
| `attend.v2.getCollect` | POST | `/attend/v2/getCollect` | 查询汇总明细 | userIds、startDate、endDate |
| `attend.v2.getEarlyOut` | POST | `/attend/v2/getEarlyOut` | 查询早退明细 | userIds、startDate、endDate |
| `attend.v2.getHoliday` | POST | `/attend/v2/getHoliday` | 查询法定节假日 | userIds、startDate、endDate |
| `attend.v2.getHolidayWork` | POST | `/attend/v2/getHolidayWork` | 查询节假日出勤明细 | userIds、startDate、endDate |
| `attend.v2.getLate` | POST | `/attend/v2/getLate` | 查询迟到明细 | userIds、startDate、endDate |
| `attend.v2.getLeave` | POST | `/attend/v2/getLeave` | 查询请假明细 | userIds、startDate、endDate |
| `attend.v2.getOut` | POST | `/attend/v2/getOut` | 查询外出明细 | userIds、startDate、endDate |
| `attend.v2.getOverTime` | POST | `/attend/v2/getOverTime` | 查询加班明细 | userIds、startDate、endDate |
| `attend.v2.getPlayWork` | POST | `/attend/v2/getPlayWork` | 查询非工作日出勤明细 | userIds、startDate、endDate |
| `attend.v2.getUnchecked` | POST | `/attend/v2/getUnchecked` | 查询未打卡明细 | userIds、startDate、endDate |
| `attend.v2.getWorkDay` | POST | `/attend/v2/getWorkDay` | 查询工作日明细 | userIds、startDate、endDate |
| `attend.vacationBalance` | POST | `/api/attend/web/open/getVacationBalance` | 人员假期余额查询 | userid（可自动注入） |
| `attend.web.open.getFlowDuration` | POST | `/api/attend/web/open/getFlowDuration` | 获取考勤流程时长计算 | userid（可自动注入） |
| `attend.web.open.syncMachineData` | POST | `/api/attend/web/open/syncMachineData` | 同步考勤数据 | deviceId、signData、signData.userNum、signData.signDate |
