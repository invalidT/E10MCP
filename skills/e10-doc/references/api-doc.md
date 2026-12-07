# 接口速查：doc（57 个）

> 由 `tools/build-skills.mjs` 从 `catalog/catalog.json`（官方文档 v10.0.2501.01）自动生成，请勿手工修改。
> 调用方式：`e10 api call <接口 id> --input-json '{"参数":"值"}'`；参数细节用 `e10 api schema <接口 id>` 查看。
> 认证参数（access_token / access_name / access_pwd / corpid / secret_key）由 CLI 自动注入，不要传入。

| 接口 id | 方法 | 路径 | 说明 | 主要必填参数 |
| --- | --- | --- | --- | --- |
| `doc.count` | POST | `/api/doc/document/v2/docCount` | 创建文档总数 | userid（可自动注入） |
| `doc.document.v2.addDocumentLog` | POST | `/api/doc/document/v2/addDocumentLog` | 文档详情-添加文档阅读记录 | userid（可自动注入） |
| `doc.document.v2.checkEditLock` | POST | `/api/doc/document/v2/checkEditLock` | 新建、编辑文档-是否签出验证 | userid（可自动注入） |
| `doc.document.v2.create` | POST | `/api/doc/document/v2/create` | 新建文档 | userid（可自动注入） |
| `doc.document.v2.destory` | POST | `/api/doc/document/v2/destory` | 删除文档 | userid（可自动注入） |
| `doc.document.v2.invalidate` | POST | `/api/doc/document/v2/invalidate` | 文档失效 | docId、userid（可自动注入） |
| `doc.document.v2.logs` | GET | `/api/doc/document/v2/logs` | 文档日志 | id、userid（可自动注入） |
| `doc.document.v2.property` | GET | `/api/doc/document/v2/property` | 文档属性 | id、userid（可自动注入） |
| `doc.document.v2.saveDoc` | POST | `/api/doc/document/v2/saveDoc` | 新建、编辑文档-保存 | userid（可自动注入） |
| `doc.document.v2.tabInfo` | GET | `/api/doc/document/v2/tabInfo` | 文档详情tab页 | — |
| `doc.document.v2.versions` | GET | `/api/doc/document/v2/versions` | 获取文档版本 | id、userid（可自动注入） |
| `doc.documents.list.all` | POST | `/api/doc/documents/list/all` | 全部文档列表 | userid（可自动注入） |
| `doc.documents.list.getAllCount` | POST | `/api/doc/documents/list/getAllCount` | 获取文档总数 | userid（可自动注入） |
| `doc.documents.list.mine` | POST | `/api/doc/documents/list/mine` | 我的文档列表 | userid（可自动注入） |
| `doc.download` | GET | `/api/file/v2/common/download/{fileId}` | 文件下载 | userid（可自动注入） |
| `doc.folder.list` | POST | `/api/doc/folder/list` | 文件夹列表 | userid（可自动注入） |
| `doc.folder.tree.rootNodes` | POST | `/api/doc/folder/tree/rootNodes` | 查询对应知识库下面的文件夹节点 | userid（可自动注入） |
| `doc.folder.tree.subNodes` | POST | `/api/doc/folder/tree/subNodes` | 查询文件夹的子节点 | userid（可自动注入） |
| `doc.folderList` | POST | `/api/doc/document/v2/folderDocList` | 获取指定目录下的文档列表 | — |
| `doc.info` | GET | `/api/doc/document/v2/info` | 文档详情-文档内容 | id、userid（可自动注入） |
| `doc.shareentry.v2.addShare` | POST | `/api/doc/shareentry/v2/addShare` | 添加文档共享 | — |
| `doc.upload` | POST | `/api/file/v2/common/upload` | 文件上传 | — |
| `doc.uploadBase64` | POST | `/api/file/v2/common/upload/base64` | base64上传 | — |
| `doc.v2.attList.docId` | GET | `/api/doc/v2/attList/{docId}` | 查询文档附件列表 | userid（可自动注入） |
| `file.v2.common.download.e9` | GET | `/api/file/v2/common/download/e9` | 下载E9文件 | userid（可自动注入） |
| `file.v2.common.file.getFileVersion` | POST | `/api/file/v2/common/file/getFileVersion` | 获取文件版本 | — |
| `file.v2.common.file.queryFileInfo` | POST | `/api/file/v2/common/file/queryFileInfo` | 查询文件信息 | — |
| `odoc.list.getCustomlistData` | POST | `/api/odoc/list/getCustomlistData` | 获取公文列表数据 | userid（可自动注入）、tabId |
| `odocexchange.v1.batchReceiveData` | POST | `/api/odocexchange/v1/batchReceiveData` | **批量操作（接收方签收、拒收、退回;发送方撤销收文）** | departmentCode、platformTenant |
| `odocexchange.v1.getDepartment` | GET | `/api/odocexchange/v1/getDepartment` | 获取单位信息 | departmentCode、platformTenant |
| `odocexchange.v1.getDepartmentByCodes` | GET | `/api/odocexchange/v1/getDepartmentByCodes` | 获取指定编码单位信息 | departmentCode、platformTenant |
| `odocexchange.v1.getDocumentDetail` | POST | `/api/odocexchange/v1/getDocumentDetail` | 获取公文业务数据（详情） | departmentCode、platformTenant |
| `odocexchange.v1.getOATenantByCode` | GET | `/api/odocexchange/v1/getOATenantByCode` | 获取接入系统租户信息 | departmentCode、platformTenant |
| `odocexchange.v1.getPlatAppId` | GET | `/api/odocexchange/v1/getPlatAppId` | 获取平台交换应用ID | departmentCode、platformTenant |
| `odocexchange.v1.getPlatAppTemplate` | GET | `/api/odocexchange/v1/getPlatAppTemplate` | 获取应用模板信息 | departmentCode、platformTenant |
| `odocexchange.v1.getPlatFormAdminInfo` | GET | `/api/odocexchange/v1/getPlatFormAdminInfo` | 获取当前单位管理员 | departmentCode、platformTenant |
| `odocexchange.v1.getPlatFormInfo` | GET | `/api/odocexchange/v1/getPlatFormInfo` | 获取租户信息 | departmentCode、platformTenant |
| `odocexchange.v1.getReceiveDatas` | POST | `/api/odocexchange/v1/getReceiveDatas` | 获取指定范围收文数据 | departmentCode、platformTenant |
| `odocexchange.v1.getReceiveStatus` | POST | `/api/odocexchange/v1/getReceiveStatus` | 获取收文状态 | departmentCode、platformTenant |
| `odocexchange.v1.getUnReceiveStatus` | POST | `/api/odocexchange/v1/getUnReceiveStatus` | 获取平台数据状态 | departmentCode、platformTenant |
| `odocexchange.v1.listAllDepartment` | GET | `/api/odocexchange/v1/listAllDepartment` | 获取所有单位 | departmentCode、platformTenant |
| `odocexchange.v1.listDepartment` | GET | `/api/odocexchange/v1/listDepartment` | 获取单位列表 | departmentCode、platformTenant |
| `odocexchange.v1.listDepartmentGroup` | GET | `/api/odocexchange/v1/listDepartmentGroup` | 获取单位组列表 | departmentCode、platformTenant |
| `odocexchange.v1.listExchangeField` | GET | `/api/odocexchange/v1/listExchangeField` | 获取交换平台字段设置 | departmentCode、platformTenant |
| `odocexchange.v1.listNotReceivedDocument` | GET | `/api/odocexchange/v1/listNotReceivedDocument` | 获取待接收公文列表 | departmentCode、platformTenant |
| `odocexchange.v1.listUserByCode` | POST | `/api/odocexchange/v1/listUserByCode` | 获取单位文员信息 | departmentCode、platformTenant |
| `odocexchange.v1.receiveDocument` | POST | `/api/odocexchange/v1/receiveDocument` | 确认接收公文 | departmentCode、platformTenant |
| `odocexchange.v1.receiveOperateOpinion` | POST | `/api/odocexchange/v1/receiveOperateOpinion` | 获取反馈意见（发送方获取接收方签收、拒收、退回反馈意见） | departmentCode、platformTenant |
| `odocexchange.v1.receiveOperateOpinion#2` | POST | `/api/odocexchange/v1/receiveOperateOpinion` | 获取反馈意见（接收方获取发送方撤销、作废反馈意见） | departmentCode、platformTenant |
| `odocexchange.v1.refreshThirdPlatformData` | GET | `/api/odocexchange/v1/refreshThirdPlatformData` | 刷新第三方平台数据 | departmentCode、platformTenant |
| `odocexchange.v1.sendDocToOtherDepartment` | POST | `/api/odocexchange/v1/sendDocToOtherDepartment` | 发送公文到其他单位 | departmentCode、platformTenant |
| `odocexchange.v1.sendDocToThirdDept` | POST | `/api/odocexchange/v1/sendDocToThirdDept` | 重发外部第三方系统单位 | departmentCode、platformTenant |
| `odocexchange.v1.sendDocument` | POST | `/api/odocexchange/v1/sendDocument` | 发送公文 | departmentCode、platformTenant |
| `odocexchange.v1.sendOperateOpinion` | POST | `/api/odocexchange/v1/sendOperateOpinion` | 发送反馈意见（发文方撤销、作废） | departmentCode、platformTenant |
| `odocexchange.v1.sendOperateOpinion#2` | POST | `/api/odocexchange/v1/sendOperateOpinion` | 发送反馈意见（收文方签收、拒收、退回） | departmentCode、platformTenant |
| `odocexchange.v1.verifySendDocument` | POST | `/api/odocexchange/v1/verifySendDocument` | 发送公文前校验 | departmentCode、platformTenant |
| `odocexchange.v1.viewReceiveDoc` | GET | `/api/odocexchange/v1/viewReceiveDoc` | 查看收文（更新平台查看时间） | departmentCode、platformTenant |
