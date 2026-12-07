# 文档与文件操作细节

## 一、对象关系

```text
知识库
  └── 文件夹（folderId）
        ├── 文档（docId）
        │     └── 附件（fileId）
        └── 文件（fileId）
```

- `docId`：知识文档记录 ID
- `fileId`：物理文件对象 ID（上传返回的就是它）
- `folderId`：目录节点 ID

## 二、上传

### 普通上传（multipart）

```bash
e10 doc upload --file @D:/tmp/报告.docx
```

底层是 `POST /api/file/v2/common/upload`，CLI 自动带上认证参数与 multipart 边界。

可选字段：

```bash
e10 doc upload --file @./a.docx --param folderId=123 --param name=报告
```

### base64 上传

```bash
e10 api call doc.uploadBase64 --input-json '{"fileName":"a.txt","fileBase64":"5L2g5aW9"}'
```

适合小文件（<2MB）或不方便传二进制的场景。

## 三、下载

```bash
# 按 fileId 下载
e10 doc download --file-id 738007898547445761 --save ./a.docx

# 直接调接口（需要自定义 header 时）
e10 api call doc.download --param fileId=738007898547445761
```

- CLI 的 `doc download` 会处理二进制流与文件名（`Content-Disposition`）。
- `e10 api call doc.download` 走 JSON 通道，遇到二进制会报 `non_json_response`——**下载一律用 `e10 doc download`**。

## 四、常用查询

> 文档类接口的参数多写在「请求json字段说明」表里（POST body），分页字段通常是 `current` + `pageSize`，不是 `pageNo`。

```bash
# 目录下文档
e10 api call doc.folderList --param folderId=123 --param current=1 --param pageSize=20

# 我的文档
e10 api call doc.documents.list.mine --param current=1 --param pageSize=20

# 文档总数
e10 api call doc.count --param folderId=123

# 附件列表
e10 api call doc.v2.attList.docId --param docId=738007898547445761
```

## 五、错误与限制

| 现象 | 原因 |
| --- | --- |
| `non_json_response` | 调了下载接口的 JSON 通道；改用 `e10 doc download` |
| 上传 413 | 文件超过服务端限制（nginx `client_max_body_size`） |
| 上传 401/403 | 令牌失效或没有该目录写权限 |
| 下载 404 | fileId 不存在或已被删除 |
| 文件名乱码 | 服务端未按 UTF-8 编码，按字节流保存后重命名 |

## 六、敏感数据处理

上传/下载前向用户说明：

> 该文件会提交给 OA 系统；若内容被解析，可能进入当前对话上下文。

用户明确同意后再执行，且不要把文件内容整段打印到对话里。
