# 流程查询：条件、时间、分页

## 一、三个列表接口的差别

| 接口 | 语义 | 典型问题 |
| --- | --- | --- |
| `workflow.todo` | 待我处理 | 「我有哪些待办」 |
| `workflow.done` | 我已处理 | 「我审过哪些」 |
| `workflow.mine` | 我发起 | 「我提交的流程到哪了」 |
| `workflow.all` | 全部（管理视角） | 「所有流程」需谨慎，量大 |

对应的 count 接口：`workflow.todoCount` / `doneCount` / `mineCount`，参数与列表一致，只返回数量——**先数后取**能省流量。

## 二、公用参数

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `pageNo` / `pageSize` | Int | 必填；建议 pageSize 10~50 |
| `mergeShow` | Boolean | 主次账号合并显示 |
| `condition` | Object | 高级搜索条件的容器（也可平铺） |
| `requestname` | String | 审批标题（模糊） |
| `requestmark` | String | 审批编号（精确） |
| `workflowid` | String | 工作流 ID，多个用逗号 |
| `workflowtype` | String | 工作流类型 ID |
| `requestlevel` | Int | 0 正常 / 1 重要 / 2 紧急 |
| `creater` | Long | 发起人 ID |
| `creatorDepartment` / `creatorSubCompany` | Long | 发起人部门 / 分部 |
| `flowStatusList` | List | 见状态表 |
| `formFilterParam` | Object | 表单字段过滤（需 formid 或 workflowid） |
| `resultDataParam` | Object | 控制返回内容（是否带表单详情、当前节点、未操作者） |

## 三、时间条件

枚举值（大小写敏感）：

```text
CURRENT_DAY / CURRENT_WEEK / CURRENT_MONTH / CURRENT_QUARTER / CURRENT_YEAR
LAST_DAY / LAST_WEEK / LAST_MONTH / LAST_QUARTER / LAST_YEAR
CUSTOM
```

自定义区间需要成对传：

```json
{ "createdate": "CUSTOM", "createdateCustomStart": "2026-11-01 00:00:00", "createdateCustomEnd": "2026-11-30 23:59:59" }
```

维度说明：

| 维度 | 含义 | 限制 |
| --- | --- | --- |
| `createdate` | 发起日期 | 通用 |
| `finishdate` | 结束日期 | 通用 |
| `receivedate` | 接收日期 | 全部维度不支持 |
| `operatedate` | 操作日期 | 待办/全部维度不支持 |

## 四、常用查询配方

```bash
# 今天收到的待办
e10 workflow todo --param createdate=CURRENT_DAY --size 20

# 本周我提交且仍在审批中的
e10 workflow mine --param "flowStatusList=[1]" --param createdate=CURRENT_WEEK --size 20

# 紧急的待办
e10 workflow todo --param requestlevel=2 --size 10

# 某个流程的全部待办
e10 workflow todo --param workflowid=757931435795800064 --size 20

# 按标题模糊
e10 workflow todo --param requestname=差旅 --size 10

# 带当前节点与未操作者（便于判断卡在哪）
e10 api call workflow.todo --input-json '{"pageNo":1,"pageSize":10,"mergeShow":true,"resultDataParam":{"needCurrentNode":true,"needWfNames":true,"needLastOperatorInfo":true},"unOperatorParam":{"needUnOperators":true,"typeList":["0"]}}'
```

## 五、分页与体积

- 首次 `--size 10`；用户要更多时按 `pageNo` 递增。
- 需要统计总量时用 count 接口，不要把列表全拉下来数。
- 单页超过约 50 条建议 `--output` 落盘，回复里给摘要。

## 六、结果字段

```json
{
  "message": { "errcode": "0" },
  "dataList": [
    {
      "requestId": "847719101440745472",
      "requestName": "差旅报销-张三",
      "requestMark": "BX20261201",
      "creatorName": "张三",
      "receiveTime": "2026-12-01 09:30",
      "currentNodeName": "部门经理审批"
    }
  ]
}
```

`requestId` 是后续详情/同意/退回的唯一主键，**必须是字符串**。

## 七、常见问题

| 现象 | 原因 |
| --- | --- |
| 列表空但用户说有待办 | 主次账号未合并（`mergeShow`）、状态过滤过窄、时间条件写错维度 |
| 报「不支持的日期维度」 | 待办不能用 `operatedate`，全部不能用 `receivedate` |
| 表单字段过滤无效 | `formFilterParam` 需要 `formid` 或 `workflowid`，否则退化为全量 |
