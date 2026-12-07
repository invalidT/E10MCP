---
name: e10-doc
description: 泛微 OA 知识文档与文件：目录/文件夹浏览、文档列表与详情、文档属性与版本日志、文件上传（普通/base64）、文件下载、附件列表、新建编辑文档、文档共享。用户提到文档、知识库、附件、上传下载、文件夹时使用。
metadata:
  ai.workbuddy.display_name: 泛微文档助手
  ai.workbuddy.display_name_en: Weaver Document Assistant
  ai.workbuddy.description_zh: 浏览与操作 E9/E10 知识文档：目录、文档详情与属性、上传下载、附件、版本日志、共享。
  ai.workbuddy.description_en: Browse and operate documents in E9/E10: folders, document details and properties, upload/download, attachments, versions and sharing.
  ai.workbuddy.version: 2.0.0
  ai.workbuddy.author: 泛微网络科技股份有限公司
  ai.workbuddy.requires: '{"bins": ["e10"]}'
  ai.workbuddy.dependencies: '["e10-shared"]'
  ai.workbuddy.cliHelp: e10 commands
---
**开始前必须先读 [`../e10-shared/SKILL.md`](../e10-shared/SKILL.md)**。认证、连接器判据、CLI 独占凭证、输出契约、高风险写确认、安全红线以该文件为准。未登录时走 `e10-connect` 默认授权入口。`--is-connector` 本任务内只判定一次。文件上传/下载属于敏感数据处理，执行前必须取得用户同意。

# 泛微文档助手

## 适用场景

- 「知识库里有哪些文档」「这个文件夹下有什么」
- 「把这份文件传到 OA」「下载这个附件」
- 「这份文档谁改过」「文档什么属性」

## 任务入口

1. 第一轮并行发起：Read `e10-shared`（若未读）、`e10 memory get --json`（新一轮对话才需要）、读本域 reference。
2. 上传/下载前必须先向用户说明「文件内容可能进入 OA 或模型上下文」并等确认；写操作走 `e10 api prepare` → `apply`。

## 命令与接口

| 需求 | 命令 | 接口 |
| --- | --- | --- |
| 目录下文档列表 | `e10 doc list --folder <目录ID>` | `doc.folderList` |
| 文档详情（内容） | `e10 api call doc.info --param docId=<文档ID>` | `doc.info` |
| 我的文档 | `e10 api call doc.documents.list.mine --param current=1` | `doc.documents.list.mine` |
| 文件夹节点 | `e10 api call doc.folder.tree.rootNodes` / `doc.folder.tree.subNodes` | `doc.folder.tree.rootNodes` |
| 文档属性 | `e10 api call doc.document.v2.property --param docId=<文档ID>` | `doc.document.v2.property` |
| 文档版本 | `e10 api call doc.document.v2.versions --param docId=<文档ID>` | `doc.document.v2.versions` |
| 文档日志 | `e10 api call doc.document.v2.logs --param docId=<文档ID>` | `doc.document.v2.logs` |
| 附件列表 | `e10 api call doc.v2.attList.docId` | `doc.v2.attList.{docId}` |
| 上传文件 | `e10 doc upload --file @D:/path/a.docx` | `doc.upload` |
| base64 上传 | `e10 api call doc.uploadBase64 --input ...` | `doc.uploadBase64` |
| 下载文件 | `e10 doc download --file-id <fileId> --save ./a.docx` | `doc.download` |
| 文件信息 | `e10 api call file.v2.common.file.queryFileInfo --param fileId=...` | `file.v2.common.file.queryFileInfo` |
| 新建文档 | `e10 api call doc.document.v2.create --input ...` | 见速查表 |
| 文档共享 | `e10 api call doc.shareentry.v2.addShare --input ...` | 见速查表 |

## 典型流程

### 1）找文档

```bash
e10 api call doc.folderList --param folderId=<目录ID> --param current=1 --param pageSize=20 --json
e10 doc list --folder <目录ID> --param current=1 --param pageSize=20 --json
```

目录 ID 来自 `doc.folder.tree.rootNodes`（知识库根节点）与 `doc.folder.tree.subNodes`（子节点），或 `doc.folder.list`（文件夹列表）。

### 2）上传（写操作，需用户同意）

```bash
e10 doc upload --file @D:/合同/2026年度合同.docx --json
```

返回里取 `fileId`，用于关联到文档或流程附件。

上传前检查：

- 文件是否存在、大小是否超限（默认限制以 `e10 api schema doc.upload` 为准）
- 扩展名是否在允许列表内
- 是否包含敏感信息（提醒用户）

### 3）下载

```bash
e10 doc download --file-id 738007898547445761 --save ./附件.docx --json
```

直接写文件到本地，返回 `{savedTo, size}`。

## 注意

1. 文档 ID 与 fileId 不是同一个东西：`docId` 是知识文档 ID，`fileId` 是文件对象 ID。
2. 下载路径若已存在会被覆盖，提醒用户或加时间戳。
3. 上传/下载都要先说明「文件内容会进入 OA / 可能进入模型上下文」。
4. 大文件（>10MB）上传耗时较长，用默认 120 秒超时；仍超时则拆分或改用 base64 分片。
5. 文档权限按知识库/目录控制，`403` 说明没权限，不要换接口绕。

## Reference

| 主题 | 文件 |
| --- | --- |
| 上传下载细节、参数、常见错误 | [`references/usage.md`](references/usage.md) |
| 全部 57 个文档接口 | [`references/api-doc.md`](references/api-doc.md) |
