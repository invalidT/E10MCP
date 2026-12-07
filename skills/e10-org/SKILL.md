---
name: e10-org
description: 泛微 E10 组织架构查询与同步：部门/分部树、部门列表、部门成员、人员搜索（姓名/工号/账号）、成员详情、岗位职级、人员与部门同步。用户问"某个部门有哪些人""张三的 userid 是多少""组织架构长什么样""同步人员"时使用。
metadata:
  ai.workbuddy.display_name: 泛微E10组织架构助手
  ai.workbuddy.display_name_en: Weaver E10 Organization Assistant
  ai.workbuddy.description_zh: 查询与同步 E10 组织架构：部门分部树、部门成员、按姓名/工号搜人、人员详情、岗位职级。
  ai.workbuddy.description_en: Query and sync E10 organization data: department trees, members, employee search, profiles, positions and ranks.
  ai.workbuddy.version: 2.0.0
  ai.workbuddy.author: 泛微网络科技股份有限公司
  ai.workbuddy.requires: '{"bins": ["e10"]}'
  ai.workbuddy.dependencies: '["e10-shared"]'
  ai.workbuddy.cliHelp: e10 org --help
---
**开始前必须先读 [`../e10-shared/SKILL.md`](../e10-shared/SKILL.md)**。
认证、连接器 `--is-connector` 判据、CLI 独占凭证、输出契约、高风险写确认、安全红线以该文件为准。
未登录时走 `e10-connect` 默认授权入口。`--is-connector` 在本任务内只判定一次；下面示例一律省略该参数。

# 泛微 E10 组织架构助手

## 一、适用场景

- 「研发部有哪些人」「帮我查一下张三的 userid」「组织架构有几层」
- 流程 / 表单操作前需要把**姓名解析成 userid**、把**部门名解析成 depid**
- 人员、部门、岗位的同步（写操作，需谨慎）

## 二、任务入口（收到任务先做）

1. **第一轮并行发起**：
   - Read `../e10-shared/SKILL.md`（若尚未读）
   - `e10 memory get --json` —— 读部门 / 字段别名与语义（新一轮对话才需要）
   - 读 [`references/usage.md`](references/usage.md)（查询技巧与字段说明，仅查询类需要）
   - 涉及同步 / 写操作时读 [`references/api-org.md`](references/api-org.md) 确认参数
2. **执行任务**：按「三、选哪个命令」与「四、标准处理链」。
3. **任务结束保存记忆**：新澄清的部门别名、工号字段含义等，用 `e10 memory extract --msg-list '<对话 JSON>' --json` 保存。

## 三、选哪个命令（意图 → 命令路由表）

| 想做什么 | 命令 | 对应接口 |
| --- | --- | --- |
| 部门/分部树（推荐） | `e10 org tree --json` | `org.tree` |
| 部门列表（老接口，扁平） | `e10 org depts --json` | `org.deptList` |
| 某部门下成员 | `e10 org users --dept <depid> --json` | `org.deptUsers` |
| 按姓名/工号/账号搜人 | `e10 org search-user --name 张三 --json` | `org.employeeQuery` |
| 单个成员详情 | `e10 org user <userid> --json` | `org.userGet` |
| 全部人员（分页） | `e10 api call org.allUsers --param page=1 --json` | `org.allUsers` |
| **人员/部门同步（写）** | `e10 api prepare org.syncEmployee ...` → 确认 → `e10 api apply --continuation <t> --yes` | 见 [`api-org.md`](references/api-org.md) |

## 四、标准处理链

### 把姓名变成 userid（最常见的入口动作）
```bash
e10 org search-user --name 张三 --json
```
返回里取 `id` 作为 `userid`。重名时用 `--job-num` 或 `--account` 收窄：
```bash
e10 org search-user --name 张三 --job-num A001
```
重名且无法区分时，**把候选列表（姓名+部门+工号）给用户选**，不要自己猜。

### 看组织架构
```bash
e10 org tree --json
e10 org tree --param containDisableOrg=true
```
层级字段在返回的 `orgList` 里（`type` 区分 subcompany / department），展开子级用 `parentOrgIds` 过滤。

### 查部门成员
```bash
e10 org users --dept <depid>                 # 默认在职、含子部门
e10 org users --dept <depid> --child 0       # 只看本部门
e10 org users --dept <depid> --status ALL    # 含离职
```

### 同步类写操作（prepare → apply）
```bash
e10 api schema org.syncEmployee           # 先看参数与字段映射
e10 api prepare org.syncEmployee --input ./employees.json --json
# 向用户复述：同步范围、条数、字段映射、影响 → 等明确确认
e10 api apply org.syncEmployee --input ./employees.json \
  --continuation <prepare返回的continuation> --yes --json
# 只做一次只读回查
e10 org search-user --name <某人> --json
```
同步类接口会覆盖 / 新增 OA 数据，必须先用小批量验证；`continuation` 绑定入参指纹，
数据文件变化会拒绝执行。

## 五、渲染规则

- 搜人：按「姓名 / userid / 部门 / 工号」列候选，重名时全部列出让用户选。
- 组织树：按层级缩进展示部门名与类型，不贴原 JSON。
- 部门成员：列「姓名 / userid / 状态」，超过 20 人先给前 20 + 总数。
- 人员 ID 是 19 位左右数字串，**按字符串处理**，不要转 Number（会丢精度）。
- 涉及手机号、身份证等敏感字段时最小化展示；不输出任何凭据。

## 六、错误处置

- `type=auth` → 按 `e10-connect` 重新授权后只重放一次。
- `type=api` + errcode 非 0 → 原样转述，不换接口绕。
- `confirmation_required` / `continuation_*` → 回到 prepare 重走确认，不手工构造 continuation。
- 写操作 `write_uncertain` / 超时 → 禁止重试，用只读查询核对当前状态并如实告知。

## 注意事项

1. 老接口（`deptList`、`allUsers`、`userGet`）官方已标注「不推荐、有性能问题」，能用 `org.tree` / `org.employeeQuery` 就不要用。
2. 组织数据量大时用分页（`--param current=1 --param pageSize=100`），不要一次拉全量。

## Reference

| 主题 | 文件 |
| --- | --- |
| 组织/人员/岗位/职级全部 31 个接口与必填参数 | [`references/api-org.md`](references/api-org.md) |
| 查询技巧、分页、字段说明 | [`references/usage.md`](references/usage.md) |
