# 组织架构查询技巧

## 一、选对接口

| 需求 | 用 | 不要用 |
| --- | --- | --- |
| 组织树 / 按条件查部门 | `org.tree`（`/api/hrm/restful/queryOrg`） | `deptList`（老接口，全量返回） |
| 按姓名/工号/账号查人 | `org.employeeQuery`（`/api/hrm/restful/queryEmployee`） | `allUsers`（一次 1000 条，无检索） |
| 部门成员 | `org.deptUsers` | — |
| 单人详情 | `org.userGet` | — |

## 二、`org.tree` 常用参数

| 参数 | 说明 |
| --- | --- |
| `ids` / `codeList` | 按 ID / 编号精确查 |
| `typeList` | `["subcompany"]` / `["department"]` 过滤类型 |
| `parentOrgIds` / `parentCodeList` | 查某个节点下的子节点 |
| `containDisableOrg` | 是否包含停用组织（默认 false） |
| `containExtend` | 是否返回扩展字段 |
| `loadAllChilds` | 是否一次性加载全部下级 |
| `current` / `pageSize` | 分页，建议 pageSize ≤ 200 |

## 三、`org.employeeQuery` 常用参数

| 参数 | 说明 |
| --- | --- |
| `nameLikeList` | 姓名模糊匹配（数组） |
| `jobNumList` | 工号（数组） |
| `account` | 登录账号 |
| `departmentIds` / `subcompanyIds` | 按部门/分部过滤（需先拿到 ID） |
| `userStatusList` | 人员状态（在职/离职等） |
| `returnFieldList` | 只返回需要的字段，减小体积 |
| `current` / `pageSize` | 分页 |

## 四、姓名 → userid 的稳妥做法

1. `e10 org search-user --name 张三 --json`
2. 结果 0 条 → 换 `--account` 或工号再试一次，仍无则告知用户「查无此人」，不要编造 ID。
3. 结果多条 → 把「姓名 + 部门 + 工号」列给用户确认。
4. 结果 1 条 → 直接使用其 `id`。

## 五、字段精度

- `id` / `userid` / `depid` 都是**长整型数字字符串**，JS 里保持 string，禁止 `Number()`。
- 时间字段多为数组或 `yyyy-MM-dd HH:mm:ss` 字符串，按返回原样呈现。

## 六、同步类接口（写）

| 接口 id | 作用 | 风险 |
| --- | --- | --- |
| `org.syncDept` | 同步部门 | 会新增/更新组织数据 |
| `org.syncSubcompany` | 同步分部 | 同上 |
| `org.syncEmployee` | 同步人员 | 覆盖人员字段，影响登录与流程 |
| `org.syncPosition` | 同步岗位 | 影响人员岗位关系 |
| `org.syncExtra` | 同步兼职 | 影响多岗位任职 |

执行纪律：

1. 先 `--dry-run` 看请求体；
2. 用 1~2 条数据验证字段映射；
3. 确认后再批量，批次 ≤ 50 条；
4. 每批后抽查一个人/部门确认结果。
