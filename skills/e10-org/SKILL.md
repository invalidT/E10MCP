---
name: e10-org
description: 泛微 OA 组织架构查询与同步：部门/分部树、部门列表、部门成员、人员搜索（姓名/工号/账号）、成员详情、岗位职级、人员与部门同步。用户问"某个部门有哪些人""张三的 userid 是多少""组织架构长什么样""同步人员"时使用。
metadata:
  ai.workbuddy.display_name: 泛微组织架构助手
  ai.workbuddy.display_name_en: Weaver Organization Assistant
  ai.workbuddy.description_zh: 查询与同步 E9/E10 组织架构：部门分部树、部门成员、按姓名/工号搜人、人员详情、岗位职级。
  ai.workbuddy.description_en: Query and sync organization data in E9/E10, including department trees, department members, employee search by name or job number, profiles, positions and ranks.
  ai.workbuddy.version: 1.0.0
  ai.workbuddy.author: 泛微网络科技股份有限公司
  ai.workbuddy.requires: '{"bins": ["e10"]}'
  ai.workbuddy.dependencies: '["e10-shared"]'
---
**开始前先读 [`../e10-shared/SKILL.md`](../e10-shared/SKILL.md)**（安装检查、输出契约、安全规则）。

# 泛微组织架构助手

## 适用场景

- 「研发部有哪些人」「帮我查一下张三的 userid」「组织架构有几层」
- 流程/表单操作前需要把**姓名解析成 userid**、把**部门名解析成 depid**
- 人员、部门、岗位的同步（写操作，需谨慎）

## 命令一览

| 想做什么 | 命令 | 对应接口 |
| --- | --- | --- |
| 部门/分部树（推荐） | `e10 org tree` | `org.tree`（`/api/hrm/restful/queryOrg`） |
| 部门列表（老接口，扁平） | `e10 org depts` | `org.deptList`（`/department/v2/list`） |
| 某部门下成员 | `e10 org users --dept <depid>` | `org.deptUsers`（`/user/v3/departmentUsers`） |
| 按姓名/工号/账号搜人 | `e10 org search-user --name 张三` | `org.employeeQuery` |
| 单个成员详情 | `e10 org user <userid>` | `org.userGet`（`/user/v3/get`） |
| 全部人员（分页） | `e10 api call org.allUsers --param page=1` | `org.allUsers` |
| 岗位/职级 | `e10 api call org.syncPosition` 等 | 见 [`references/api-org.md`](references/api-org.md) |

## 典型流程

### 1）把姓名变成 userid（最常见的入口动作）

```bash
e10 org search-user --name 张三 --json
```

返回里取 `id` 作为 `userid`。重名时用 `--job-num` 或 `--account` 收窄：

```bash
e10 org search-user --name 张三 --job-num A001
```

> 重名且无法区分时，**把候选列表（姓名+部门+工号）给用户选**，不要自己猜一个。

### 2）看组织架构

```bash
e10 org tree --json                       # 含分部与部门
e10 org tree --param containDisableOrg=true   # 连停用的一起看
```

层级字段在返回的 `orgList` 里（`type` 区分 subcompany / department），需要展开子级时用 `parentOrgIds` 过滤。

### 3）查部门成员

```bash
e10 org users --dept 4976712892262724949              # 默认在职、含子部门
e10 org users --dept 4976712892262724949 --child 0    # 只看本部门
e10 org users --dept 4976712892262724949 --status ALL # 含离职
```

### 4）人员同步 / 部门同步（写操作）

```bash
e10 api schema org.syncEmployee    # 先看参数
e10 api call org.syncEmployee --input ./employees.json --dry-run
```

**同步类接口会覆盖/新增 OA 数据**，执行前必须向用户确认数据范围与字段映射，并先用小批量验证。

## 结果怎么读

- `org.tree`：`{ message:{errcode}, orgList:[{ id, name, type, parentId, ... }] }`
- `org.deptUsers`：`{ users:[{ id, name, status, ... }] }`
- `org.search-user`：`{ employeeList:[{ id, name, jobNum, ... }] }`

人员 ID（userid）是 19 位左右的数字串，**按字符串处理**，不要转成 Number（会丢精度）。

## 注意事项

1. 老接口（`deptList`、`allUsers`、`userGet`）官方已标注「不推荐、有性能问题」，能用 `org.tree` / `org.employeeQuery` 就不要用它们。
2. 组织数据量大时用分页（`--param current=1 --param pageSize=100`），不要一次拉全量。
3. 同步类接口属于**高风险写操作**，按 `e10-shared` 的确认与回查纪律执行。
4. 涉及手机号、身份证等敏感字段时，回复里做最小化展示。

## Reference

| 主题 | 文件 |
| --- | --- |
| 组织/人员/岗位/职级全部 31 个接口与必填参数 | [`references/api-org.md`](references/api-org.md) |
| 查询技巧、分页、字段说明 | [`references/usage.md`](references/usage.md) |
