# 发起流程

发起比查询复杂：要确定「用哪个流程（workflowId）」+「表单字段怎么填」。**不要凭感觉拼参数**，按下面四步走。

## 第一步：确定 workflowId

```bash
# 按名称模糊查流程定义
e10 workflow defs --name 请假 --json
# 或按类型查
e10 workflow defs --type -1 --json
```

返回 `baseInfoList[]`，取 `id`（即 workflowId）与 `workflowName`。

- 多个同名流程 → 把「名称 + 类型 + 创建时间」列给用户选。
- 查不到 → 可能是用户没有发起权限，或名称不匹配（试简称）。

> 官方「前台可发起工作流列表」接口依赖 `wfpCode`，多数环境不好用；`workflow.defList` 更稳。

## 第二步：看表单字段

```bash
e10 api schema workflow.createV2
```

`formdata` 的结构与流程表单定义一致，字段名来自：

```bash
e10 workflow defs --name 请假                    # 拿到 workflowId
e10 api call workflow.v2.getFieldById --param id=<流程表ID> --json      # 按流程表 ID 查字段
e10 api call workflow.core.paService.v1.getFieldOption --param id=<表单ID> --param fieldName=<字段> --json  # 查选项值
```

字段类型决定取值形态：

| 类型 | 传值 |
| --- | --- |
| 单行文本/多行文本 | 字符串 |
| 数字/金额 | 数字或数字字符串 |
| 日期 | `yyyy-MM-dd` 或 `yyyy-MM-dd HH:mm:ss` |
| 浏览按钮（人员/部门） | 对应 ID（人员先 `e10 org search-user`） |
| 选择框 | 选项值（不是显示文本） |

## 第三步：先 dry-run，再创建

```bash
e10 api call workflow.createV2 --input-json '{
  "workflowId": 1234567890123456789,
  "requestname": "请假-张三-2026年12月",
  "isnextflow": 1,
  "isVerifyFormRequired": true,
  "formdata": { "main": { "leaveType": "0", "startDate": "2026-12-02", "endDate": "2026-12-03", "reason": "家中有事" } }
}' --dry-run
```

确认请求体无误后去掉 `--dry-run` 执行。

关键参数：

| 参数 | 说明 |
| --- | --- |
| `workflowId` | 必填 |
| `requestname` | 流程标题，不传按系统默认规则生成 |
| `isnextflow` | 0 存草稿，1 直接流转（推荐显式传） |
| `isVerifyFormRequired` | 流转时是否校验必填（建议 true，避免创建出半成品） |
| `formdata` | 表单数据，主表通常包在 `main` 下 |
| `remark` | 创建时的签字意见 |
| `requestId` | 可自定义流程 ID（一般不用） |

## 第四步：验证

```bash
e10 workflow mine --size 5 --json     # 应能看到刚创建的流程
e10 workflow detail <新requestId> --json
```

## 常见问题

| 现象 | 原因 / 处置 |
| --- | --- |
| `workflowId` 无效 | 用了旧版本 ID；用 `workflow.defList` 取当前活动版本的 id |
| 报必填字段缺失 | 用 `isVerifyFormRequired:true` 先暴露问题，再补齐 |
| 人员字段传了姓名 | 浏览按钮字段要传 ID，先 `e10 org search-user` |
| 选项字段传了中文标签 | 要传选项值（value），用 `workflow.core.paService.v1.getFieldOption` 查 |
| 创建成功但没流转 | `isnextflow` 传了 0，或首页节点需要手工提交 |
| 重复创建 | 网络超时后**不要重试**；先 `workflow mine` 查是否已创建 |

## 纪律

1. 一次只创建一条，验证成功再批量。
2. 创建属于写操作：先向用户复述「流程名 + 标题 + 关键字段」。
3. 表单字段不确定就问用户，**不要编造业务值**（金额、日期、事由）。
