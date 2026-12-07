# 应用授权登录与多身份模型

## 一、为什么需要「身份」这一层

泛微 OA 里「登录账号」和「人员档案」不是一对一：

| 关系 | 来源接口 | 表现 |
| --- | --- | --- |
| 一个人员 ↔ 多个登录账号 | `POST /api/basicserver/v1/login/findAccount` | 同一人可用登录名 / 工号 / 手机号 / 邮箱登录 |
| 一个登录账号 ↔ 多个人员档案 | `checkAccount` 返回的 `employeeId` 与 `getUserInfo` 返回的 `userId` 可能不同 | 集团多分部、多套人员档案、账号被复用 |

所以登录成功后不能直接假定「就是某个人」，而要拿到**候选列表**再决定。

## 二、会话结构

`~/.e10-mcp/tokens/<profile>.json`（0600）：

```json
{
  "accessToken": "at-1",
  "refreshToken": "rt-1",
  "expiresAt": 1796000000000,
  "tokenType": "oauth2",
  "baseUrl": "https://oa.example.com",
  "profile": "default",
  "session": {
    "method": "oauth2-browser",
    "account": "zhangsan",
    "loginAt": "2026-12-01T23:00:00.000Z",
    "cookie": "JSESSIONID=...（仅 E9 写入）"
  },
  "identities": [
    {
      "userId": "1001",
      "name": "张三",
      "dept": "研发中心",
      "jobNum": "A001",
      "account": "zhangsan",
      "accounts": { "loginName": "zhangsan", "mobile": "138...", "email": "..." },
      "source": "oauth2",
      "loginAt": "2026-12-01T23:00:00.000Z"
    }
  ],
  "activeUserId": "1001"
}
```

- `session.method`：`oauth2-browser`（OA 授权页）/ `account`（E10 账号登录）/ `e9-login`（E9 登录校验）/ `manual`；
- `identities`：登录过程中发现的全部候选；
- `activeUserId`：当前选定身份。**多候选且未选定时不写这个字段**，让调用侧显式提示。

## 三、解析顺序（调用需要 userid 的接口时）

1. 调用方显式传入的 `userid` 业务参数；
2. 命令行 `--as <账号|userid|姓名>`，或 MCP 的 `as` 参数；
3. 会话里的 `activeUserId`；
4. 会话只有一个身份 → 用它；
5. profile 上配置的固定 `userId`（CI 场景）；
6. 以上都没有且候选有多个 → 抛 `auth/ambiguous_identity`，附候选列表。

错误示例：

```json
{
  "ok": false,
  "error": {
    "type": "auth",
    "subtype": "ambiguous_identity",
    "message": "当前登录账号关联多个身份，请先选择要使用的人员",
    "hint": "候选身份：\n  1. 李四 · 上海分部 · 工号 B002（userid 205）\n  2. 张三 · 研发中心 · 工号 A001（userid 101）\n选择方式：e10 auth identity use <序号|账号|userid>，或单次调用时加 --as <账号|userid>"
  }
}
```

## 四、命令

```bash
e10 auth identity                          # 列表，* 为当前身份
e10 auth identity use 2                    # 按序号
e10 auth identity use zhangsan             # 按账号
e10 auth identity use 1001                 # 按 userid
e10 auth identity remove 2                 # 移除（当前身份被移除时自动回落到唯一剩余身份）

e10 workflow todo --as zhangsan            # 单次指定，不改默认
e10 api call workflow.approve --param requestId=123 --as 1001
```

`e10 auth status` 会显示：登录方式、登录账号、登录时间、身份候选与当前身份；
`--json` 输出 `identities`、`activeUserId`、`ambiguous` 字段，便于上层判断。

## 五、给智能体的行为约定

1. **不要猜身份**：`ambiguous_identity` 出现时，把候选转述给用户，让用户说「用第几个 / 用某某」；
2. **不要改默认身份去讨好一次调用**：一次性场景用 `--as`，只有用户明确说「以后都用某某」才 `identity use`；
3. **不要跨人冒用**：切换身份只影响 `userid`（操作人留痕），令牌始终是登录者本人的，不能用于越权；
4. 写操作（提交、审批、退回、删除）前必须确认「用哪个身份 + 对哪条单据」，两者都明确后再执行。
