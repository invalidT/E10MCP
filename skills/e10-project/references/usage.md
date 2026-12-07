# 项目与任务字段说明

## 一、项目（mainline）

| 字段 | 说明 |
| --- | --- |
| `id` | 项目 ID（字符串） |
| `name` | 项目名称 |
| `groupId` / `mainlineGroupId` | 项目分类 ID |
| `ownerId` / `managerId` | 负责人 |
| `beginDate` / `endDate` | 起止日期 |
| `status` | 项目状态（进行中/已完成等，取值以实际返回为准） |
| `progress` | 进度百分比 |

查询条件（`queryMainlines`）通常支持：`name`、`status`、`ownerId`、`updateTime` 区间、分页。

## 二、任务（task）

| 字段 | 说明 |
| --- | --- |
| `id` | 任务 ID |
| `name` | 任务名称 |
| `mainlineId` | 所属项目 |
| `parentId` | 父任务（子任务） |
| `ownerId` | 负责人（人员 ID） |
| `status` | 状态（`todo` / `doing` / `finished` 等，用 `project.taskStatusList` 查当前可变更值） |
| `beginDate` / `dueDate` | 起止日期 |
| `priority` | 优先级 |
| `workingTime` | 计划工时 |

## 三、工时

```bash
# 查询团队工时
e10 api call task.v2.queryRealWorkingTimes --input-json '{"startDate":"2026-12-01","endDate":"2026-12-31","pageNo":1,"pageSize":50}'

# 填报
e10 api call task.v2.fillRealWorkingTimes --input-json '{
  "fillRecords": [
    { "taskId": "5117956818993913546", "userId": "1001", "workingTime": 4, "workingTimeDate": "2026-12-02", "description": "接口联调" }
  ]
}'
```

`workingTime` 单位为小时，支持小数（如 0.5）。

## 四、批量接口

```json
// project.createTask（数组）
[
  { "name": "任务A", "mainlineId": 123, "ownerId": "1001" },
  { "name": "任务B", "mainlineId": 123, "ownerId": "1002" }
]
```

批量接口对单条失败的处理各不相同，**建议先单条验证再批量**，批量结果里逐条核对成功与否。

## 五、常见问题

| 现象 | 原因 |
| --- | --- |
| 我的项目为空 | 当前 userid 不是项目成员；确认 `profile.userId` |
| 任务状态改不了 | 目标状态不在 `project.taskStatusList` 返回值里 |
| 工时填报失败 | 日期范围被锁定（已归档期间）、或工时超上限 |
| 项目查询超时 | 一次拉太多，加时间范围与分页 |
