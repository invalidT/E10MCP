---
name: e10-attend
description: 泛微 OA 考勤：签到签退、签到签退记录、假期余额、请假/出差/外出/加班/迟到/早退/旷工明细、缺勤与汇总、工作日与节假日、考勤流程保存与时长计算。用户提到考勤、打卡、请假、加班、假期余额、迟到早退时使用。
metadata:
  ai.workbuddy.display_name: 泛微考勤助手
  ai.workbuddy.display_name_en: Weaver Attendance Assistant
  ai.workbuddy.description_zh: 查询与处理 E9/E10 考勤：打卡、签到记录、假期余额、请假出差加班明细、考勤汇总与流程。
  ai.workbuddy.description_en: Query and handle attendance in E9/E10: punch records, vacation balance, leave, business trip, overtime details, summaries and attendance workflows.
  ai.workbuddy.version: 2.0.0
  ai.workbuddy.author: 泛微网络科技股份有限公司
  ai.workbuddy.requires: '{"bins": ["e10"]}'
  ai.workbuddy.dependencies: '["e10-shared"]'
  ai.workbuddy.cliHelp: e10 commands
---
**开始前必须先读 [`../e10-shared/SKILL.md`](../e10-shared/SKILL.md)**。认证、连接器判据、CLI 独占凭证、输出契约、高风险写确认、安全红线以该文件为准。未登录时走 `e10-connect` 默认授权入口。`--is-connector` 本任务内只判定一次。

# 泛微考勤助手

## 适用场景

- 「我还有几天年假」「这个月迟到几次」「我昨天打卡了没」
- 「拉一下 11 月的加班明细」「部门缺勤汇总」
- 「帮我在考勤流程里保存一条请假数据」

## 任务入口

1. 第一轮并行发起：Read `e10-shared`（若未读）、`e10 memory get --json`（新一轮对话才需要）、读本域 reference。
2. 写操作一律 `e10 api prepare <id> <入参> --json` → 用户确认 → `e10 api apply <id> <同样入参> --continuation <token> --yes --json` → 一次只读回查。

## 命令与接口

| 需求 | 命令 / 接口 |
| --- | --- |
| 假期余额 | `e10 attend balance --json` → `attend.vacationBalance` |
| 签到签退（带地点） | `e10 api call attend.check --param ...` → `attend.check` |
| 签到记录 | `e10 api call attend.signIn --param ...` → `attend.signIn` |
| 签退记录 | `e10 api call attend.signOut --param ...` → `attend.signOut` |
| 请假明细 | `e10 api call attend.v2.getLeave --param startDate=... --param endDate=...` |
| 出差/外出/加班 | `attend.v2.getBusinessTrip` / `attend.v2.getOut` / `attend.v2.getOverTime` |
| 迟到/早退/旷工 | `attend.v2.getLate` / `attend.v2.getEarlyOut` / `attend.v2.getAbsenteeism` |
| 缺勤明细 / 汇总 | `attend.v2.getAbsence` / `attend.v2.getCollect` |
| 节假日/工作日 | `attend.v2.getHoliday` / `attend.v2.getWorkDay` |
| 考勤流程保存 | `attend.saveFlow`（`/api/generic/invoke/attend/saveFlowData`） |
| 流程时长计算 | `attend.web.open.getFlowDuration` |

> 考勤明细类的完整清单：`e10 api list --group attend`（共 23 个）。

## 典型流程

### 1）查假期余额

```bash
e10 attend balance --json
```

返回按假期类型（年假/调休/病假…）列出总额、已用、剩余。

### 2）查某月考勤明细

```bash
e10 api call attend.v2.getLeave --param startDate=2026-11-01 --param endDate=2026-11-30 --json
```

时间参数名各接口略有差异（`startDate/endDate` 或 `beginDate/endDate`），以 `e10 api schema` 为准。

### 3）汇总

```bash
e10 api call attend.v2.getCollect --param userId=1001 --param startDate=2026-11-01 --param endDate=2026-11-30 --json
```

## 注意

1. 考勤数据与人员强相关：多数接口要 `userid`，CLI 会用 `profile.userId` 自动注入；查别人时需要显式传。
2. 日期区间不要太长（建议 ≤ 1 个月），否则容易超时。
3. `attend.check`（签到签退）是**写操作**，会真实产生打卡记录，必须用户明确要求才执行。
4. 考勤流程保存（`attend.saveFlow`）影响流程数据，按写操作纪律确认。
5. 金额/时长单位：小时为小数（0.5 = 半小时），天数为小数（0.5 天）。

## Reference

| 主题 | 文件 |
| --- | --- |
| 考勤接口参数、时间区间约定 | [`references/usage.md`](references/usage.md) |
| 全部 23 个考勤接口 | [`references/api-attend.md`](references/api-attend.md) |
