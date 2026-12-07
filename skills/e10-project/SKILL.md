---
name: e10-project
description: 泛微 OA 项目与任务：查我的项目/团队项目/项目计划任务、项目分类与自定义字段、新建修改删除项目；任务的查询、创建、更新、状态流转、工时填报与查询。用户提到项目、任务、工时、计划、里程碑时使用。
metadata:
  ai.workbuddy.display_name: 泛微项目任务助手
  ai.workbuddy.display_name_en: Weaver Project & Task Assistant
  ai.workbuddy.description_zh: 管理 E9/E10 项目与任务：项目列表与详情、计划任务、任务增改、状态流转、工时填报。
  ai.workbuddy.description_en: Manage projects and tasks in E9/E10: project lists and details, planned tasks, task CRUD, status transitions and work-hour reporting.
  ai.workbuddy.version: 2.0.0
  ai.workbuddy.author: 泛微网络科技股份有限公司
  ai.workbuddy.requires: '{"bins": ["e10"]}'
  ai.workbuddy.dependencies: '["e10-shared"]'
  ai.workbuddy.cliHelp: e10 commands
---
**开始前必须先读 [`../e10-shared/SKILL.md`](../e10-shared/SKILL.md)**。认证、连接器判据、CLI 独占凭证、输出契约、高风险写确认、安全红线以该文件为准。未登录时走 `e10-connect` 默认授权入口。`--is-connector` 本任务内只判定一次。

# 泛微项目任务助手

## 适用场景

- 「我参与哪些项目」「这个项目有哪些任务」「任务完成到哪一步了」
- 「建一个任务派给张三」「把这个任务标记完成」
- 「我这个月填了多少工时」

## 任务入口

1. 第一轮并行发起：Read `e10-shared`（若未读）、`e10 memory get --json`（新一轮对话才需要）、读本域 reference。
2. 写操作一律 `e10 api prepare <id> <入参> --json` → 用户确认 → `e10 api apply <id> <同样入参> --continuation <token> --yes --json` → 一次只读回查。

## 项目

| 需求 | 命令 / 接口 |
| --- | --- |
| 我的项目 | `e10 project mine --json` → `mainline.v2.mineInfo` |
| 团队项目 | `e10 api call mainline.v2.queryMainlines --input ./q.json` |
| 项目详情 | `e10 api call mainline.v2.info --param id=<项目ID>` |
| 项目计划任务 | `e10 api call mainline.v2.queryMainlineTasks --param mainlineId=<项目ID>` |
| 项目分类 | `e10 api call mainline.v2.queryMainlineCategories` |
| 分类自定义字段 | `e10 api call mainline.v2.queryFormInfoByMainlineGroup --param groupId=<分类ID>` |
| 项目关联事项 | `e10 api call mainline.v2.queryMainlineRelevances` |
| 新建/修改/删除 | `mainline.v2.create` / `update` / `delete`（写操作，需确认） |

## 任务

| 需求 | 接口 |
| --- | --- |
| 我的任务 | `task.v2.mineInfo` |
| 团队任务 | `task.v2.queryTasks` |
| 任务详情 | `task.v2.info` |
| 任务类型 | `task.v2.queryTaskTypes` |
| 新建任务 | `task.v2.create`（或批量 `project.createTask`） |
| 修改任务 | `task.v2.update`（或批量 `project.updateTask`） |
| 可变更状态 | `project.taskStatusList` |
| 工时查询 | `task.v2.queryRealWorkingTimes` |
| 填报工时 | `task.v2.fillRealWorkingTimes` |

```bash
e10 api call task.v2.mineInfo --input-json '{"pageNo":1,"pageSize":20}' --json
```

## 典型流程

### 1）从项目到任务

```bash
e10 project mine --json                                  # 拿到项目 id
e10 api call mainline.v2.queryMainlineTasks --param mainlineId=<项目ID> --json
```

### 2）新建任务

```bash
e10 api schema task.v2.create
e10 api call task.v2.create --input-json '{
  "name": "完成开放平台对接",
  "mainlineId": 123456789,
  "ownerId": "1001",
  "beginDate": "2026-12-02",
  "dueDate": "2026-12-06"
}' --dry-run
```

`ownerId` 必须是人 员 ID，先用 `e10 org search-user --name 张三` 解析。

### 3）更新状态

```bash
e10 api call project.taskStatusList --input-json '{"taskIds":["123"]}'    # 看允许的目标状态
e10 api call task.v2.update --input-json '{"id":"123","status":"finished"}'
```

## 注意

1. 项目的 `id`、任务的 `id` 都是长数字字符串，按字符串处理。
2. 批量任务接口（`project.createTask` / `updateTask`）参数是数组，**单批 ≤ 20 条**，先小批量验证。
3. 工时涉及考核数据，填报前确认日期、时长、任务归属。
4. 删除项目/任务属高风险写操作，按 `e10-shared` 的确认纪律执行。

## Reference

| 主题 | 文件 |
| --- | --- |
| 项目/任务字段与筛选条件 | [`references/usage.md`](references/usage.md) |
| 全部 27 个项目任务接口 | [`references/api-project.md`](references/api-project.md) |
