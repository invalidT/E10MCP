# 流程操作：同意、退回、撤回与协同操作

## 一、操作前必读

1. **先查详情**：`e10 workflow detail <requestId>`，确认标题、编号、发起人、当前节点。
2. **再向用户复述**：对象 + 动作 + 意见 + 影响，取得明确同意。
3. **只执行一次**：写接口不做自动重试（重复提交会造成重复审批）。
4. **结果不确定**：只读回查一次，然后如实报告状态。

## 二、同意 / 提交

```bash
e10 workflow approve <requestId> --remark 同意
```

| 参数 | 说明 |
| --- | --- |
| `requestId` | 必填，流程实例 ID |
| `remark` | 签字意见，CLI 默认「同意」 |
| `userCurrentNodeId` | 当前节点 ID（多节点/回退场景需要，可用 `--node-id`） |
| `selectFlowParam` | 指定出口/下一节点操作者（复杂审批流） |
| `formdata` | 提交流程时同时保存表单 |
| `isFlowToFreePath` | 是否走自由流程 |

出口有多条、且下一节点必须指定操作者时，用 `--input-json` 传 `selectFlowParam`，**不要反复试错提交**。

## 三、退回

```bash
e10 workflow reject <requestId> --remark "发票抬头有误" --to-type 1
```

`RejectToType` 取值（`--to-type`）：

| 值 | 方式 | 是否需要目标节点 |
| --- | --- | --- |
| 0 | 自由退回 | 需要 `RejectToNodeid` |
| 1 | 逐级退回 | 通常不需要 |
| 2 | 指定范围退回 | 需要目标节点 |
| 3 | 按出口退回 | 不需要 |
| 不传 | 用后台配置的默认方式 | — |

退回意见**必须由用户提供**，CLI 不会默认填；没有意见时先问用户。

## 四、撤回 / 强制收回 / 强制结束

| 操作 | 命令 | 说明 |
| --- | --- | --- |
| 撤回（发起人） | `e10 workflow withdraw <requestId> --remark 撤回` | 已被处理/归档的流程不能撤回 |
| 强制收回（管理员） | `e10 api call workflow.forceWithdraw --param requestId=...` | 高风险，需管理员权限 |
| 强制结束 | `e10 api call workflow.forceEnd --param requestId=...` | 直接终止流程，**必须明确告知后果** |

## 五、协同类操作（转办、加签、抄送等）

这些操作参数较多，统一用 `e10 api schema` 查：

```bash
e10 api schema workflow.core.paService.v1.transferOperator   # 转办
e10 api schema workflow.core.paService.v1.addSignOperator    # 加审/加签
e10 api schema workflow.core.paService.v1.ccTo               # 抄送
e10 api schema workflow.core.paService.v1.forward            # 转发
```

典型参数：`requestId`、`receiveOperators[]`（人员 ID 数组，先经 `e10 org search-user` 解析）、`remark`。

**接收人名称必须先解析成 userid**，重名时让用户确认，不要猜。

## 六、写操作失败的处理

| 情况 | 动作 |
| --- | --- |
| 返回 `ok:true` | 成功；如需可做一次 `detail` 回查 |
| `type=api` + 「已被处理 / 无权操作」 | 原样告知用户，不重试 |
| `type=network` 且请求已发出 | **不重试**，`detail` 核对当前节点 |
| 连续 2 次失败 | 停止，报告现状与建议 |

## 七、批量操作

CLI 没有内置批量提交命令，需要循环时：

1. 先用只读接口把 `requestId` 列表算出来，报「共 N 条」给用户确认；
2. 逐条执行，记录成功/失败；
3. 失败的单独报告，不要整批重跑；
4. 每 10 条暂停确认一次（避免误操作放大）。

## 八、不要做

- 不要用固定的 `--remark 同意` 批量同意用户没看过的流程。
- 不要在未确认 `requestId` 的情况下执行写操作。
- 不要为了「试一下」而调用 `workflow.delete`、`forceEnd`。
