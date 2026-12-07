# 考勤接口参数与约定

## 一、接口分组

| 类别 | 接口（id 前缀） |
| --- | --- |
| 打卡 | `attend.check`（返回地点）、`attend.v2.check`、`attend.signIn`、`attend.signOut` |
| 假期 | `attend.vacationBalance` |
| 明细 | `attend.v2.getLeave`、`getBusinessTrip`、`getOut`、`getOverTime`、`getLate`、`getEarlyOut`、`getAbsenteeism`、`getUnchecked`、`getAppeals`、`getHolidayWork`、`getPlayWork` |
| 统计 | `attend.v2.getAbsence`、`attend.v2.getCollect`、`attend.v2.getWorkDay` |
| 流程 | `attend.saveFlow`、`attend.web.open.getFlowDuration` |
| 同步 | `attend.web.open.syncMachineData`（考勤机数据） |

完整清单：

```bash
e10 api list --group attend
```

## 二、通用参数

| 参数 | 说明 |
| --- | --- |
| `userid` | 人员 ID（CLI 自动注入当前 profile 的 userId） |
| `startDate` / `endDate` | 区间，`yyyy-MM-dd`；部分接口用 `beginDate` |
| `pageNo` / `pageSize` | 分页 |

## 三、签到签退

```bash
# 签到（写操作，会真实产生记录）
e10 api call attend.check --input-json '{"checkType":"in","checkAddress":"公司"}' --dry-run
```

`checkType`：`in` 签到 / `out` 签退（以 `e10 api schema attend.check` 的说明为准）。
支持返回签到时间与地点（`attend.check` 的 V2 版本）。

## 四、假期余额

返回结构通常为数组，每项包含假期类型、总额度、已使用、剩余、有效期。展示时按「类型 / 剩余 / 有效期」列表给用户。

## 五、汇总与统计

```bash
e10 api call attend.v2.getCollect \
  --param userId=1001 --param startDate=2026-11-01 --param endDate=2026-11-30 --json
```

统计类接口返回的是聚合数据（应出勤、实际出勤、请假、加班、迟到次数等），**不要自己用明细重算**，两者口径可能不同。

## 六、耗时与超时

- 区间 > 1 个月时先缩小范围或分页；
- 部门级查询（多人）容易超时，按人循环 + 汇总；
- 单次请求超过 30 秒会超时，可用 `E10_TIMEOUT_MS=60000`。

## 七、口径提醒

- 「旷工」与「缺勤」不是一回事：旷工是未请假且未出勤，缺勤包含请假等。
- 调休、年假余额有有效期，跨年查询要分段。
- 加班时长可能按「折算系数」计算，以系统返回为准。
