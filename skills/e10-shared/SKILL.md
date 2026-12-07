---
name: e10-shared
description: 泛微 OA（E9/E10）开放平台 CLI 的共享规则：命令可用性检查、授权边界、JSON 输出契约、大结果处理、高风险写入、安全红线与 reference 路由。任何 e10-* 技能执行前都应先读本文件。
metadata:
  ai.workbuddy.display_name: 泛微CLI共享规则
  ai.workbuddy.display_name_en: Weaver CLI Shared Rules
  ai.workbuddy.description_zh: e10 CLI 的底座规则：安装检查、E9/E10 授权、输出契约、危险操作确认、安全边界与文档路由。
  ai.workbuddy.description_en: Shared rules for the e10 CLI: installation checks, E9/E10 authorization, output contract, high-risk write confirmation, safety boundaries and reference routing.
  ai.workbuddy.version: 1.0.0
  ai.workbuddy.author: 泛微网络科技股份有限公司
  ai.workbuddy.requires: '{"bins": ["e10"]}'
---
# e10 CLI 共享规则

所有 `e10-*` 业务技能的底座。业务技能只描述「做什么」，命令形态、授权、输出与安全边界一律以本文件为准。

## 一、开工前 30 秒自检

按顺序执行，**不要跳步、不要并发猜测**：

```bash
e10 --version          # 命令是否可用 + 接口目录版本
e10 doctor             # 环境、profile、凭据完整性
e10 auth status        # 是否已登录、令牌是否过期
```

- `e10: command not found` / 退出码 127 → 见 [`references/installation.md`](references/installation.md)，**先区分「装了但不在 PATH」与「确实没装」**，不要直接重装。
- `profile_missing` → 还没有配置 OA 环境，用 `e10 config init` 或 `e10 auth login`（见 `e10-auth` 技能）。
- `auth status` 显示未登录 → 先授权，**不要**让业务命令自己撞一次 401。

## 二、授权是 CLI 的独占职责

1. 令牌、cookie、app_secret、E9 公钥**只能由 CLI 内部持有**。禁止向用户索取、在回复中展示、写入文件或代码。
2. 授权入口只有三个：`e10 auth login`（浏览器授权页）、`e10 auth login --base-url ...`（参数直连）、`e10 auth set-token`（手工令牌）。业务技能不得自建登录流程。
3. 用户问「有没有登录 / 连的是哪套 OA」时，用 `e10 auth status --json` / `e10 config show` 回答，**不要**去读 `~/.e10-mcp` 下的文件。
4. 多套环境用 `--profile <名称>` 区分；未指定时用 `config.current`，不要自行假设环境。

## 三、输出契约

- 默认：stdout 只输出接口返回的 `data`（美化 JSON），适合直接读。
- `--json`：stdout 输出完整 envelope，便于程序判断：

```json
{ "ok": true, "status": 200, "operation": { "id": "workflow.todo", "method": "POST", "path": "..." }, "data": { }, "message": { "errcode": "0" } }
```

- 失败：**stdout 为空，错误在 stderr**，退出码即错误大类：

| 退出码 | type | 含义 | 处置 |
| --- | --- | --- | --- |
| 0 | — | 成功 | 继续 |
| 2 | usage | 参数错、接口 id 不存在、缺少路径参数 | 按提示补参数，**不要重试原命令** |
| 3 | config | 未配置 profile / 缺凭据 | 引导用户配置或授权 |
| 4 | auth | 未登录、令牌失效、code 无效、IP 白名单 | 重新授权后**只重放一次** |
| 5 | api | 业务接口返回 errcode≠0 | 原样转述接口提示，**不要改写、不要绕过** |
| 6 | network | 连不上、超时、证书问题 | 检查地址/网络，最多重试 1 次 |

判断成功**只看 `ok` 字段或退出码**，不要用「终端没报错」当成功。

## 四、结果体积控制

- 列表类先小页：`--size 10`（或 `--param pageSize=10`），需要更多再翻页，**不要一次拉全量**。
- 结构化明细较大时用 `--output <文件>` 落盘，回复里只给摘要 + 路径。
- 回复用户时给**摘要与关键字段**，不要把原始 JSON 整段贴出来（除非用户明确要求原文）。

## 五、高风险写操作

以下操作**必须**先向用户复述「对象 + 动作 + 影响」并取得明确同意，再执行一次：

- 流程：`workflow approve`、`workflow reject`、`workflow withdraw`、`api call workflow.delete`
- 表单/业务数据：`form.v2.create|update|delete`、`crm.v2.create|update|delete`、`mainline.v2.delete`、`api/task/v3/*`
- 任何 `e10 api call` 指向 `POST`/`DELETE` 且语义为提交、审批、删除、转办、委托的接口

执行后：

1. 只做**一次**只读回查确认（例如 `workflow detail`），不反复调用写接口。
2. 返回 `write_uncertain` / 超时 / 网络中断时**禁止重试写入**，改为只读核对并如实告知用户当前状态。
3. 批量操作先用只读接口算出条数，向用户报「范围 + 条数」，确认后再执行。

## 六、文件与敏感数据

涉及附件、图片、本地文件、远程文件 URL 的操作（`doc upload`、`doc download`、`api call doc.upload`、`base64` 上传等）执行前必须说明：

> 文件内容会提交给 OA 系统处理，可能被上传至业务系统或解析服务，并进入当前模型上下文。

得到用户明确同意后再执行；用户只给了路径不等于同意上传。

## 七、超时与重试预算

| 命令类别 | 单次超时 | 重试策略 |
| --- | --- | --- |
| `--version` / `doctor` / `auth status` | 60 秒 | 最多 1 次 |
| 只读查询（`api call` GET / 列表类 POST） | 120 秒 | 网络类错误最多 1 次 |
| 写入类（提交、退回、删除、同步） | 600 秒 | **禁止自动重试** |
| `auth login`（浏览器授权） | 300 秒 | 禁止重试，超时即让用户重新发起 |

超时后不要换地址、换认证方式反复试；先看 stderr 的 `type/subtype` 再决定。

## 八、Reference 路由

| 触发条件 | 先读 |
| --- | --- |
| 命令不存在、PATH 问题、首次安装、`npm link` | [`references/installation.md`](references/installation.md) |
| 输出格式、退出码、脚本化调用、结果太大 | [`references/output-contract.md`](references/output-contract.md) |
| 准备执行写入/删除/审批、结果不确定 | [`references/safety.md`](references/safety.md) |
| errcode 含义、常见失败原因、无法连接 | [`references/troubleshooting.md`](references/troubleshooting.md) |
| 业务接口清单（报表、e-Builder、基础架构、云桥、国际化等） | `references/api-*.md` |

## 九、通用纪律

1. **不要猜参数**：调用不确定的接口前先 `e10 api schema <id>`，字段名以它为准。
2. **不要自造接口**：只调用 `e10 api list` 里真实存在的 operation，不拼 HTTP、不改路径。
3. **不要吞错误**：接口报错要原样转述并说明「本次操作没有完成」。
4. **不要编造业务结果**：命令没返回的数据不补齐、不推测。
5. 用户是中文语境时全程中文，技术字段名保留原文。
