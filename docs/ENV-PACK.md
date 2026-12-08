# 环境包（Environment Pack）：按真实 E10 系统沉淀、版本化下发

> 定位修正（2026-12-08）：MCP 不能只做静态的 406 接口通用通道。私有化 E10 每个环境的
> 版本、模块、流程、门户接口路径都不同。产品必须提供一条
> **"管理员登录 → 探测 → 沉淀 → 发布 → 使用者强制下发 → 调用"** 的流水线。
> 本文件是这条流水线的设计契约。

## 1. 核心模型

**环境包 = 一份 zip**，是一个专用 E10 应用里**唯一存放的文件**。

- 该应用由管理员专门创建，不含任何业务内容，只作为环境包的"仓库"。
- 每次沉淀生成一个 zip 版本号（如 `pack-20261208.1.zip`），包内是完整快照：
  接口索引、CLI 脚本、Python 辅助、文档、markdown 话术模板等任意文件。
- 使用者本地不解析该应用的内容，只做一件事：下载 zip → 校验 → 解压到本地 packs 目录。

为什么用 zip + 专用应用（而不是存多个文档/附件）：
- 包内可能同时包含 CLI、py、doc、markdown 等异构文件，单文件原子性好；
- 版本是一个整体，不会出现"索引更新了但脚本还是旧的"；
- 权限完全复用 E10 应用本身的授权体系，不需要另建服务端。

## 2. zip 内部结构（约定）

```
pack.zip
├── manifest.json          # 版本、生成时间、系统版本、源应用、文件清单与 sha256
├── catalog.json           # 当前环境可用的接口清单（基线探活 + 门户抓包增量）
├── endpoints.md           # 该环境实测有效的请求路径、入参、取数位置
├── workflows.json         # 可建流程清单（workflowid + 名称 + 分类）
├── menus.json             # 应用菜单树
├── memory-seed.json       # 业务别名/字段语义的初始种子（不含凭据）
├── scripts/               # CLI 辅助脚本、py 工具
└── docs/                  # 该环境专属话术、字段说明
```

**红线**：zip 内禁止出现任何凭据（cookie、token、app_secret、账号密码）。
`manifest.json` 只记录公钥性质的元信息。

## 3. 流水线（五个命令）

| 命令 | 执行者 | 动作 |
| --- | --- | --- |
| `e10 distill` | 管理员 | 浏览器登录后自动采集：系统版本、授权模块、应用菜单、可建流程、门户接口探活；生成 pack.zip |
| `e10 pack publish` | 管理员 | 把 pack.zip 上传到专用 E10 应用（唯一文件），版本号 +1 |
| `e10 sync` | 使用者 | 从专用应用下载最新 zip，校验 sha256，解压到 `~/.e10-mcp/packs/<version>/` |
| `e10 pack verify` | 使用者 | 校验本地包完整性与版本 |
| CLI 调用闸门 | 自动 | 每次 `e10 api` / 业务命令执行前比对远端版本；缺失或过期 → 拒绝，报 `pack_stale` 并提示 `e10 sync` |

管理员新建应用、新建流程后：重跑 `e10 distill`（增量 diff）→ `publish` → 版本 +1 →
全体使用者 `sync` 后才能继续调用。**未下发不得使用**，这是问题 5 的硬约束。

## 4. 采集动作固定清单（distill）

1. 版本探测：`/build/moduleversion.json`、`/api/basicserver/queryLicenseModulesInfo`
2. 应用菜单：`/api/cusapp/app/allMenus?appId=<app>&terminalType=PC`
3. 可建流程：`POST /api/workflow/list/newflow/getNewFlowListData`
   入参 `{"wfpBelongTypeCode":"1","loadOfsFlow":1,"clientCtrl":1}`，取 `data.listData`
4. 常用流程：`POST /api/workflow/list/wfcenter/getQuickApplyListData`
5. 开放平台接口探活：对 catalog 中候选接口逐个只读探测，标记可用/不可用
6. 门户接口路径：优先查 `endpoints.md` 已固化路径；版本不同则监听菜单 XHR 反推并回写

采集动作在 `e10-connect/references/endpoints.md` 有对应的真实路径与入参原文。
采集过程用浏览器登录态（cookie），凭据只留在本机 CLI profile，不进包。

## 5. 仓库应用约定

- 应用名建议：`E10MCP-EnvPack`（可由管理员在创建时指定）。
- 应用内只存**一个文件** `pack.zip`；上传新版本时覆盖，历史版本可在包内 manifest 里追溯。
- 使用者需要该应用的"查看/下载"权限即可，不需要管理员权限。
- 若上传接口在目标版本不同，按 endpoints.md 的抓包方法反推一次并回写。

## 6. 与现有体系的关系

- catalog 的 406 个开放平台接口：**降级为基线底板**，环境包里的 catalog.json 才是当前环境真值。
- 业务 skill（workflow/org 等）：从环境包读流程清单、菜单、路径，不再硬编码。
- `e10-connect`：仍是未登录时的默认授权入口，distill 复用它的登录态与浏览器经验。
- `prepare→apply`、`memory`、`renderMarkdown` 三项机制保持不变，继续作用在上层调用链。

## 7. 验收标准

1. 管理员在一个全新私有化环境跑 `e10 distill`，生成的 zip 含该环境真实可建流程与接口清单；
2. `publish` 后，另一台机器上的使用者 `sync` 能下载并校验成功；
3. 使用者本地包被删/过期时，任何 `e10 api` 或业务命令都被拒绝，提示 `pack_stale`；
4. 管理员新建一条流程后重跑 distill + publish，使用者未 sync 时无法调用新流程；
5. zip 内无凭据，权限完全复用 E10 应用授权。
