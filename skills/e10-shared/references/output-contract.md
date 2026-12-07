# 输出契约与脚本化调用

## 一、两种输出模式

| 模式 | 命令 | stdout | 适用 |
| --- | --- | --- | --- |
| 业务数据 | `e10 api call workflow.todo` | 只输出接口 `data` | 人看、快速取数 |
| 结构化信封 | `e10 api call workflow.todo --json` | `{ok, status, operation, data, message}` | 程序判断、多步编排 |

结构化信封示例：

```json
{
  "ok": true,
  "status": 200,
  "operation": { "id": "workflow.todo", "title": "待办流程列表", "method": "POST", "path": "/api/workflow/list/paService/v1/getToDoWorkflowRequestList" },
  "data": { "message": { "errcode": "0", "errmsg": "success" }, "dataList": [ ] },
  "message": { "errcode": "0", "errmsg": "success" }
}
```

失败时 stdout 为空，stderr 输出：

```json
{ "ok": false, "error": { "type": "auth", "subtype": "token_invalid", "message": "无效的 access_token（errcode=200007）", "retryable": false, "errcode": "200007", "hint": "接口：workflow.todo（POST /api/...）" } }
```

设置 `E10_JSON_ERRORS=1` 可强制错误也走 JSON（默认是 `✗ 消息` + `提示：` 的可读格式）。

## 二、退出码

| 退出码 | type | 典型 subtype |
| --- | --- | --- |
| 0 | — | 成功 |
| 1 | unknown | 未捕获异常（`E10_DEBUG=1` 看堆栈） |
| 2 | usage | `operation_not_found`、`path_param_missing`、`ambiguous_operation` |
| 3 | config | `profile_missing`、`missing_corpid`、`missing_appkey` |
| 4 | auth | `token_invalid`、`code_invalid`、`refresh_token_expired`、`ip_not_allowed` |
| 5 | api | `openapi_error`、`rate_limited`、`quota_exceeded` |
| 6 | network | `econnrefused`、`enotfound`、`etimedout` |

脚本里请以退出码或 `ok` 字段判断，**不要**用「stderr 有没有内容」。

## 三、参数传递

```bash
# 内联 JSON（推荐，字段名以 e10 api schema 为准）
e10 api call workflow.todo --input-json '{"pageNo":1,"pageSize":10,"mergeShow":true}'

# 单个参数（自动识别数字/布尔，支持 a.b 嵌套）
e10 api call workflow.approve --param requestId=847719101440745472 --param remark=同意

# JSON 文件（字段很多时）
e10 api call form.v2.create --input ./payload.json

# 额外 query 参数（少数接口要求）
e10 api call org.tree --param pageSize=10 --query authMode=2

# 只看请求不发出去（排障/审计）
e10 api call workflow.todo --dry-run
```

注意：参数名里带 `.` 的是**嵌套结构字段**（如 `sender.workCode`），必须用 `--input-json` 传真正的嵌套对象，`--param sender.workCode=x` 只适用于 CLI 的嵌套展开场景，提交前建议 `--dry-run` 核对。

## 四、大结果与落盘

```bash
# 列表小页
e10 workflow todo --size 5 --json

# 结构化结果落盘，回复只给摘要
e10 api call doc.folderList --param folderId=123 --output ./docs.json

# 文件下载
e10 doc download --file-id 738007898547445761 --save ./附件.docx
```

判断依据：单次输出超过约 500 行时改为 `--output` + 摘要，避免把整份数据塞进对话。

## 五、环境变量

| 变量 | 作用 |
| --- | --- |
| `E10_MCP_HOME` | 配置与令牌目录（默认 `~/.e10-mcp`） |
| `E10_PROFILE` | 默认 profile |
| `E10_BASE_URL` / `E10_CORPID` / `E10_APP_KEY` / `E10_APP_SECRET` / `E10_USER_ID` | 覆盖当前 profile 的连接信息（适合 CI/容器） |
| `E10_TIMEOUT_MS` | 单次请求超时（默认 30000） |
| `E10_DEBUG=1` | 打印异常堆栈 |
| `E10_VERBOSE=1` | 在 stderr 打印实际调用的方法与路径 |
| `NODE_EXTRA_CA_CERTS` | 内网自签证书场景指定 CA |
