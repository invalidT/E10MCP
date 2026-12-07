# 开放平台接口目录

> 由 `tools/build-catalog.mjs` 自动生成，来源：D:/公司文件/开放平台文档/开放平台接口文档汇总_10.0.2501.01.md
> 版本：10.0.2501.01　接口总数：406　生成时间：2026-12-01T15:28:59.466Z

调用方式：`e10 api call <id> --input-json '{"参数":"值"}'`，查询参数用 `e10 api schema <id>`。

## attend（23）

| id | 方法 | 路径 | 说明 |
| --- | --- | --- | --- |
| `attend.check` | POST | `/api/attend/web/open/check` | 考勤签到签退（返回签到时间地点） |
| `attend.saveFlow` | POST | `/api/generic/invoke/attend/saveFlowData` | 考勤流程保存 |
| `attend.signIn` | POST | `/api/attend/web/open/getSignInData` | 签到接口查询 |
| `attend.signOut` | POST | `/api/attend/web/open/getSignOutData` | 签退接口查询 |
| `attend.v2.check` | POST | `/attend/v2/check` | 考勤签到签退 |
| `attend.v2.getAbsence` | POST | `/attend/v2/getAbsence` | 查询缺勤明细 |
| `attend.v2.getAbsenteeism` | POST | `/attend/v2/getAbsenteeism` | 查询旷工日期 |
| `attend.v2.getAppeals` | POST | `/attend/v2/getAppeals` | 查询申诉明细 |
| `attend.v2.getBusinessTrip` | POST | `/attend/v2/getBusinessTrip` | 查询出差明细 |
| `attend.v2.getCollect` | POST | `/attend/v2/getCollect` | 查询汇总明细 |
| `attend.v2.getEarlyOut` | POST | `/attend/v2/getEarlyOut` | 查询早退明细 |
| `attend.v2.getHoliday` | POST | `/attend/v2/getHoliday` | 查询法定节假日 |
| `attend.v2.getHolidayWork` | POST | `/attend/v2/getHolidayWork` | 查询节假日出勤明细 |
| `attend.v2.getLate` | POST | `/attend/v2/getLate` | 查询迟到明细 |
| `attend.v2.getLeave` | POST | `/attend/v2/getLeave` | 查询请假明细 |
| `attend.v2.getOut` | POST | `/attend/v2/getOut` | 查询外出明细 |
| `attend.v2.getOverTime` | POST | `/attend/v2/getOverTime` | 查询加班明细 |
| `attend.v2.getPlayWork` | POST | `/attend/v2/getPlayWork` | 查询非工作日出勤明细 |
| `attend.v2.getUnchecked` | POST | `/attend/v2/getUnchecked` | 查询未打卡明细 |
| `attend.v2.getWorkDay` | POST | `/attend/v2/getWorkDay` | 查询工作日明细 |
| `attend.vacationBalance` | POST | `/api/attend/web/open/getVacationBalance` | 人员假期余额查询 |
| `attend.web.open.getFlowDuration` | POST | `/api/attend/web/open/getFlowDuration` | 获取考勤流程时长计算 |
| `attend.web.open.syncMachineData` | POST | `/api/attend/web/open/syncMachineData` | 同步考勤数据 |

## auth（3）

| id | 方法 | 路径 | 说明 |
| --- | --- | --- | --- |
| `auth.code` | GET | `/oauth2/authorize` | 获取code信息 |
| `auth.refreshToken` | POST | `/oauth2/refresh_token` | 刷新accessToken信息 |
| `auth.token` | POST | `/oauth2/access_token` | 获取accessToken信息 |

## base（4）

| id | 方法 | 路径 | 说明 |
| --- | --- | --- | --- |
| `base.checkAccount` | POST | `/api/basicserver/v1/logincheck/checkAccount` | 账号密码校验 |
| `basicserver.open.mobileOffline` | POST | `/api/basicserver/open/mobileOffline` | 移动端退出登录 |
| `basicserver.v1.login.findAccount` | POST | `/api/basicserver/v1/login/findAccount` | 获取团队人员账号信息 |
| `basicserver.v1.login.sysLogout` | POST | `/api/basicserver/v1/login/sysLogout` | pc端退出登录 |

## bridge（7）

| id | 方法 | 路径 | 说明 |
| --- | --- | --- | --- |
| `eb.open.hrm.v1.bindUser` | POST | `/api/eb/open/hrm/v1/bindUser` | 添加用户绑定关系 |
| `eb.open.hrm.v1.getEmployeeIdByThirdUserId` | GET | `/api/eb/open/hrm/v1/getEmployeeIdByThirdUserId` | 根据第三方用户id获取oa用户id |
| `eb.open.hrm.v1.getThirdUserByOaEmployeeId` | GET | `/api/eb/open/hrm/v1/getThirdUserByOaEmployeeId` | 根据oa用户id获取第三方用户信息 |
| `eb.open.hrm.v1.getThirdUserByOaEmployeeId#2` | GET | `/api/eb/open/hrm/v1/getThirdUserByOaEmployeeId` | 根据第三方用户id获取oa用户信息 |
| `eb.open.hrm.v1.getThirdUserListByOaEmployeeIdList` | POST | `/api/eb/open/hrm/v1/getThirdUserListByOaEmployeeIdList` | 根据oa用户id列表获取第三方用户信息列表 |
| `eb.open.hrm.v1.unBindUser` | POST | `/api/eb/open/hrm/v1/unBindUser` | 删除用户绑定关系 |
| `eb.open.thirdapi.v1.getAccessToken` | GET | `/api/eb/open/thirdapi/v1/getAccessToken` | 获取第三方APP的accessToken |

## crm（48）

| id | 方法 | 路径 | 说明 |
| --- | --- | --- | --- |
| `crm.contactRecord` | POST | `/api/crm/v2/employeeComment` | 获取联系客户记录 |
| `crm.opportunityComment` | POST | `/api/crm/common/comment/createComment` | 商机新增评论 |
| `crm.v2.addPayment` | POST | `/crm/v2/addPayment` | 订单新建期次、回款、付款、开票 |
| `crm.v2.create` | POST | `/crm/v2/create` | 新增客户 |
| `crm.v2.create.capital` | POST | `/crm/v2/create` | 创建资金 |
| `crm.v2.create.clue` | POST | `/crm/v2/create` | 新增线索 |
| `crm.v2.create.contact` | POST | `/crm/v2/create` | 新增联系人 |
| `crm.v2.create.opportunity` | POST | `/crm/v2/create` | 新增商机 |
| `crm.v2.create.order` | POST | `/crm/v2/create` | 新增订单 |
| `crm.v2.create.product` | POST | `/crm/v2/create` | 新增产品 |
| `crm.v2.delete` | POST | `/crm/v2/delete` | 删除客户 |
| `crm.v2.delete.capital` | POST | `/crm/v2/delete` | 删除资金 |
| `crm.v2.delete.clue` | POST | `/crm/v2/delete` | 删除线索 |
| `crm.v2.delete.contact` | POST | `/crm/v2/delete` | 删除联系人 |
| `crm.v2.delete.opportunity` | POST | `/crm/v2/delete` | 删除商机 |
| `crm.v2.delete.order` | POST | `/crm/v2/delete` | 删除订单 |
| `crm.v2.delete.product` | POST | `/crm/v2/delete` | 删除产品 |
| `crm.v2.deletePayment` | POST | `/crm/v2/deletePayment` | 订单删除期次、回款、付款、开票等 |
| `crm.v2.divertCapital` | POST | `/crm/v2/divertCapital` | 资金转出 |
| `crm.v2.get` | GET | `/crm/v2/get` | 查询客户 |
| `crm.v2.get.capital` | GET | `/crm/v2/get` | 查询资金 |
| `crm.v2.get.clue` | GET | `/crm/v2/get` | 查询线索 |
| `crm.v2.get.contact` | GET | `/crm/v2/get` | 查询联系人 |
| `crm.v2.get.opportunity` | GET | `/crm/v2/get` | 查询商机 |
| `crm.v2.get.order` | GET | `/crm/v2/get` | 查询订单 |
| `crm.v2.get.product` | GET | `/crm/v2/get` | 查询产品 |
| `crm.v2.getChanged` | GET | `/crm/v2/getChanged` | 获取增删改的订单 |
| `crm.v2.getCustomFields` | GET | `/crm/v2/getCustomFields` | 订单获取自定义表单字段 |
| `crm.v2.getCustomFields.product` | GET | `/crm/v2/getCustomFields` | 产品获取自定义表单字段 |
| `crm.v2.getCustomForms` | GET | `/crm/v2/getCustomForms` | 订单获取自定义表单 |
| `crm.v2.getCustomForms.product` | GET | `/crm/v2/getCustomForms` | 产品获取自定义表单 |
| `crm.v2.getManagingCluePools` | GET | `/crm/v2/getManagingCluePools` | 获取管理的线索池 |
| `crm.v2.getPayment` | POST | `/crm/v2/getPayment` | 订单查询期次、回款、付款、开票等 |
| `crm.v2.rechargeCapital` | POST | `/crm/v2/rechargeCapital` | 资金充值 |
| `crm.v2.search` | GET | `/crm/v2/search` | 搜索客户 |
| `crm.v2.search.capital` | GET | `/crm/v2/search` | 搜索资金 |
| `crm.v2.search.clue` | GET | `/crm/v2/search` | 搜索线索 |
| `crm.v2.search.contact` | GET | `/crm/v2/search` | 搜索联系人 |
| `crm.v2.search.order` | GET | `/crm/v2/search` | 搜索订单 |
| `crm.v2.search.product` | GET | `/crm/v2/search` | 搜索产品 |
| `crm.v2.searchPayment` | POST | `/crm/v2/searchPayment` | 订单搜索期次、回款、付款、开票等 |
| `crm.v2.update` | POST | `/crm/v2/update` | 修改客户 |
| `crm.v2.update.capital` | POST | `/crm/v2/update` | 修改资金 |
| `crm.v2.update.contact` | POST | `/crm/v2/update` | 修改联系人 |
| `crm.v2.update.opportunity` | POST | `/crm/v2/update` | 修改商机 |
| `crm.v2.update.order` | POST | `/crm/v2/update` | 修改订单 |
| `crm.v2.update.product` | POST | `/crm/v2/update` | 修改产品 |
| `crm.v2.updatePayment` | POST | `/crm/v2/updatePayment` | 订单修改期次、回款、付款、开票 |

## doc（57）

| id | 方法 | 路径 | 说明 |
| --- | --- | --- | --- |
| `doc.count` | POST | `/api/doc/document/v2/docCount` | 创建文档总数 |
| `doc.document.v2.addDocumentLog` | POST | `/api/doc/document/v2/addDocumentLog` | 文档详情-添加文档阅读记录 |
| `doc.document.v2.checkEditLock` | POST | `/api/doc/document/v2/checkEditLock` | 新建、编辑文档-是否签出验证 |
| `doc.document.v2.create` | POST | `/api/doc/document/v2/create` | 新建文档 |
| `doc.document.v2.destory` | POST | `/api/doc/document/v2/destory` | 删除文档 |
| `doc.document.v2.invalidate` | POST | `/api/doc/document/v2/invalidate` | 文档失效 |
| `doc.document.v2.logs` | GET | `/api/doc/document/v2/logs` | 文档日志 |
| `doc.document.v2.property` | GET | `/api/doc/document/v2/property` | 文档属性 |
| `doc.document.v2.saveDoc` | POST | `/api/doc/document/v2/saveDoc` | 新建、编辑文档-保存 |
| `doc.document.v2.tabInfo` | GET | `/api/doc/document/v2/tabInfo` | 文档详情tab页 |
| `doc.document.v2.versions` | GET | `/api/doc/document/v2/versions` | 获取文档版本 |
| `doc.documents.list.all` | POST | `/api/doc/documents/list/all` | 全部文档列表 |
| `doc.documents.list.getAllCount` | POST | `/api/doc/documents/list/getAllCount` | 获取文档总数 |
| `doc.documents.list.mine` | POST | `/api/doc/documents/list/mine` | 我的文档列表 |
| `doc.download` | GET | `/api/file/v2/common/download/{fileId}` | 文件下载 |
| `doc.folder.list` | POST | `/api/doc/folder/list` | 文件夹列表 |
| `doc.folder.tree.rootNodes` | POST | `/api/doc/folder/tree/rootNodes` | 查询对应知识库下面的文件夹节点 |
| `doc.folder.tree.subNodes` | POST | `/api/doc/folder/tree/subNodes` | 查询文件夹的子节点 |
| `doc.folderList` | POST | `/api/doc/document/v2/folderDocList` | 获取指定目录下的文档列表 |
| `doc.info` | GET | `/api/doc/document/v2/info` | 文档详情-文档内容 |
| `doc.shareentry.v2.addShare` | POST | `/api/doc/shareentry/v2/addShare` | 添加文档共享 |
| `doc.upload` | POST | `/api/file/v2/common/upload` | 文件上传 |
| `doc.uploadBase64` | POST | `/api/file/v2/common/upload/base64` | base64上传 |
| `doc.v2.attList.docId` | GET | `/api/doc/v2/attList/{docId}` | 查询文档附件列表 |
| `file.v2.common.download.e9` | GET | `/api/file/v2/common/download/e9` | 下载E9文件 |
| `file.v2.common.file.getFileVersion` | POST | `/api/file/v2/common/file/getFileVersion` | 获取文件版本 |
| `file.v2.common.file.queryFileInfo` | POST | `/api/file/v2/common/file/queryFileInfo` | 查询文件信息 |
| `odoc.list.getCustomlistData` | POST | `/api/odoc/list/getCustomlistData` | 获取公文列表数据 |
| `odocexchange.v1.batchReceiveData` | POST | `/api/odocexchange/v1/batchReceiveData` | **批量操作（接收方签收、拒收、退回;发送方撤销收文）** |
| `odocexchange.v1.getDepartment` | GET | `/api/odocexchange/v1/getDepartment` | 获取单位信息 |
| `odocexchange.v1.getDepartmentByCodes` | GET | `/api/odocexchange/v1/getDepartmentByCodes` | 获取指定编码单位信息 |
| `odocexchange.v1.getDocumentDetail` | POST | `/api/odocexchange/v1/getDocumentDetail` | 获取公文业务数据（详情） |
| `odocexchange.v1.getOATenantByCode` | GET | `/api/odocexchange/v1/getOATenantByCode` | 获取接入系统租户信息 |
| `odocexchange.v1.getPlatAppId` | GET | `/api/odocexchange/v1/getPlatAppId` | 获取平台交换应用ID |
| `odocexchange.v1.getPlatAppTemplate` | GET | `/api/odocexchange/v1/getPlatAppTemplate` | 获取应用模板信息 |
| `odocexchange.v1.getPlatFormAdminInfo` | GET | `/api/odocexchange/v1/getPlatFormAdminInfo` | 获取当前单位管理员 |
| `odocexchange.v1.getPlatFormInfo` | GET | `/api/odocexchange/v1/getPlatFormInfo` | 获取租户信息 |
| `odocexchange.v1.getReceiveDatas` | POST | `/api/odocexchange/v1/getReceiveDatas` | 获取指定范围收文数据 |
| `odocexchange.v1.getReceiveStatus` | POST | `/api/odocexchange/v1/getReceiveStatus` | 获取收文状态 |
| `odocexchange.v1.getUnReceiveStatus` | POST | `/api/odocexchange/v1/getUnReceiveStatus` | 获取平台数据状态 |
| `odocexchange.v1.listAllDepartment` | GET | `/api/odocexchange/v1/listAllDepartment` | 获取所有单位 |
| `odocexchange.v1.listDepartment` | GET | `/api/odocexchange/v1/listDepartment` | 获取单位列表 |
| `odocexchange.v1.listDepartmentGroup` | GET | `/api/odocexchange/v1/listDepartmentGroup` | 获取单位组列表 |
| `odocexchange.v1.listExchangeField` | GET | `/api/odocexchange/v1/listExchangeField` | 获取交换平台字段设置 |
| `odocexchange.v1.listNotReceivedDocument` | GET | `/api/odocexchange/v1/listNotReceivedDocument` | 获取待接收公文列表 |
| `odocexchange.v1.listUserByCode` | POST | `/api/odocexchange/v1/listUserByCode` | 获取单位文员信息 |
| `odocexchange.v1.receiveDocument` | POST | `/api/odocexchange/v1/receiveDocument` | 确认接收公文 |
| `odocexchange.v1.receiveOperateOpinion` | POST | `/api/odocexchange/v1/receiveOperateOpinion` | 获取反馈意见（发送方获取接收方签收、拒收、退回反馈意见） |
| `odocexchange.v1.receiveOperateOpinion#2` | POST | `/api/odocexchange/v1/receiveOperateOpinion` | 获取反馈意见（接收方获取发送方撤销、作废反馈意见） |
| `odocexchange.v1.refreshThirdPlatformData` | GET | `/api/odocexchange/v1/refreshThirdPlatformData` | 刷新第三方平台数据 |
| `odocexchange.v1.sendDocToOtherDepartment` | POST | `/api/odocexchange/v1/sendDocToOtherDepartment` | 发送公文到其他单位 |
| `odocexchange.v1.sendDocToThirdDept` | POST | `/api/odocexchange/v1/sendDocToThirdDept` | 重发外部第三方系统单位 |
| `odocexchange.v1.sendDocument` | POST | `/api/odocexchange/v1/sendDocument` | 发送公文 |
| `odocexchange.v1.sendOperateOpinion` | POST | `/api/odocexchange/v1/sendOperateOpinion` | 发送反馈意见（发文方撤销、作废） |
| `odocexchange.v1.sendOperateOpinion#2` | POST | `/api/odocexchange/v1/sendOperateOpinion` | 发送反馈意见（收文方签收、拒收、退回） |
| `odocexchange.v1.verifySendDocument` | POST | `/api/odocexchange/v1/verifySendDocument` | 发送公文前校验 |
| `odocexchange.v1.viewReceiveDoc` | GET | `/api/odocexchange/v1/viewReceiveDoc` | 查看收文（更新平台查看时间） |

## ebuilder（22）

| id | 方法 | 路径 | 说明 |
| --- | --- | --- | --- |
| `ebuilder.coms.chart.getData` | POST | `/api/ebuilder/coms/chart/getData` | 获取图表数据 |
| `ebuilder.coms.common.getConfig` | GET | `/api/ebuilder/coms/common/getConfig` | 获取组件配置 |
| `ebuilder.coms.list.getData` | POST | `/api/ebuilder/coms/list/getData` | 获取列表数据 |
| `ebuilder.coms.navmenu.getData` | POST | `/api/ebuilder/coms/navmenu/getData` | 获取导航菜单数据 |
| `ebuilder.coms.slide.getData` | POST | `/api/ebuilder/coms/slide/getData` | 获取幻灯片数据 |
| `ebuilder.form.dataset.v1.deleteData` | POST | `/api/ebuilder/form/dataset/v1/deleteData` | 表单数据删除 |
| `ebuilder.form.dataset.v1.getAllData` | POST | `/api/ebuilder/form/dataset/v1/getAllData` | 获取分页数据 |
| `ebuilder.form.dataset.v1.getAllDataCount` | POST | `/api/ebuilder/form/dataset/v1/getAllDataCount` | 获取表单数据总数 |
| `ebuilder.form.dataset.v1.getDataById` | POST | `/api/ebuilder/form/dataset/v1/getDataById` | 根据数据ID获取表单数据 |
| `ebuilder.form.dataset.v1.getDetail` | POST | `/api/ebuilder/form/dataset/v1/getDetail` | 数据权限校验 |
| `ebuilder.form.dataset.v1.getFields` | POST | `/api/ebuilder/form/dataset/v1/getFields` | 获取表单字段信息 |
| `ebuilder.form.dataset.v1.saveFormData` | POST | `/api/ebuilder/form/dataset/v1/saveFormData` | 表单数据保存 |
| `ebuilder.form.dataset.v2.deleteData` | POST | `/api/ebuilder/form/dataset/v2/deleteData` | 删除表单数据 |
| `ebuilder.form.dataset.v2.getAllData` | POST | `/api/ebuilder/form/dataset/v2/getAllData` | 获取分页数据 |
| `ebuilder.form.dataset.v2.getAllDataCount` | POST | `/api/ebuilder/form/dataset/v2/getAllDataCount` | 获取数据总数 |
| `ebuilder.form.dataset.v2.getDataById` | POST | `/api/ebuilder/form/dataset/v2/getDataById` | 获取数据详情 |
| `ebuilder.form.dataset.v2.saveFormData` | POST | `/api/ebuilder/form/dataset/v2/saveFormData` | 新建表单数据 |
| `ebuilder.form.dataset.v2.updateFormData` | POST | `/api/ebuilder/form/dataset/v2/updateFormData` | 修改表单数据 |
| `ebuilder.form.formcfg.list.listFilter.v1.getSearchFilters` | POST | `/api/ebuilder/form/formcfg/list/listFilter/v1/getSearchFilters` | 获取表格筛选条件 |
| `ebuilder.form.formcfg.list.permission.v1.getList` | POST | `/api/ebuilder/form/formcfg/list/permission/v1/getList` | 获取表格查看权限 |
| `ebuilder.form.formcfg.list.v1.getListDatas` | POST | `/api/ebuilder/form/formcfg/list/v1/getListDatas` | 获取表格显示字段 |
| `ebuilder.form.formcfg.list.v1.listInit` | POST | `/api/ebuilder/form/formcfg/list/v1/listInit` | 获取表格基本信息 |

## expense（2）

| id | 方法 | 路径 | 说明 |
| --- | --- | --- | --- |
| `fna.workflow.core.paService.v1.getWorkflowRequest` | GET | `/api/fna/workflow/core/paService/v1/getWorkflowRequest` | 获取流程信息 |
| `fna.workflow.core.paService.v1.saveFormData` | POST | `/api/fna/workflow/core/paService/v1/saveFormData` | 保存表单数据 |

## form（22）

| id | 方法 | 路径 | 说明 |
| --- | --- | --- | --- |
| `form.v2.back` | POST | `/form/v2/back` | 回退表单数据 |
| `form.v2.classify` | GET | `/form/v2/classify` | 查询表单分类 |
| `form.v2.create` | POST | `/form/v2/create` | 新增表单数据 |
| `form.v2.createDataReportByJson` | POST | `/form/v2/createDataReportByJson` | 新增表单数据dataJson |
| `form.v2.delete` | POST | `/form/v2/delete` | 删除表单数据 |
| `form.v2.getDataInfoByIDAndParam` | POST | `/form/v2/getDataInfoByIDAndParam` | 表单支持动态参数查询（新） |
| `form.v2.getFieldById` | GET | `/form/v2/getFieldById` | 根据表单ID查询字段 |
| `form.v2.getFinfishData` | GET | `/form/v2/getFinfishData` | 根据人员ID查询已完成上报数据 |
| `form.v2.getFormByCategoryId` | GET | `/form/v2/getFormByCategoryId` | 根据分类ID查询表单 |
| `form.v2.getInfoByID` | GET | `/form/v2/getInfoByID` | 根据表单ID查询表单数据 |
| `form.v2.getInfoByIDAndParam` | GET | `/form/v2/getInfoByIDAndParam` | 表单支持动态参数查询 |
| `form.v2.getTodoData` | GET | `/form/v2/getTodoData` | 根据人员ID查询待办上报数据 |
| `form.v2.queryChangedForms` | GET | `/form/v2/queryChangedForms` | 查询时间范围内所有的增删改表单信息 |
| `form.v2.queryChangedFormsByType` | GET | `/form/v2/queryChangedFormsByType` | 根据单个类型查询时间范围内的表单信息 |
| `form.v2.queryChangedReportsByFormId` | GET | `/form/v2/queryChangedReportsByFormId` | 根据表单id查询时间区间内的增、删、改数据 |
| `form.v2.queryChangedReportsByType` | GET | `/form/v2/queryChangedReportsByType` | 根据表单id和单个类型查询时间范围内上报数据 |
| `form.v2.queryDataReportById` | GET | `/form/v2/queryDataReportById` | 根据表单数据ID查询表单数据（V2） |
| `form.v2.update` | POST | `/form/v2/update` | 更新表单数据 |
| `form.v3.createDataReportByIdVal` | POST | `/form/v3/createDataReportByIdVal` | 创建上报V3 |
| `form.v3.queryDataReportById` | GET | `/form/v3/queryDataReportById` | 根据表单数据ID查询表单数据-可返回字段id值（V3） |
| `formdatareport.v2.createDataReportByDataKey` | POST | `/api/formdatareport/v2/createDataReportByDataKey` | 根据dataKey字段创建数据 |
| `formdatareport.v2.getFieldOption` | GET | `/api/formdatareport/v2/getFieldOption` | 查询选项字段值 |

## i18n（7）

| id | 方法 | 路径 | 说明 |
| --- | --- | --- | --- |
| `i18n.currency.v1.getAllCurrencies` | POST | `/api/i18n/currency/v1/getAllCurrencies` | 获取所有币种 |
| `i18n.currency.v1.getBaseCurrency` | POST | `/api/i18n/currency/v1/getBaseCurrency` | 获取本位币 |
| `i18n.currency.v1.getCurrency` | POST | `/api/i18n/currency/v1/getCurrency` | 根据币符或者币种id获取币种 |
| `i18n.currency.v1.getEnabledCurrencies` | POST | `/api/i18n/currency/v1/getEnabledCurrencies` | 获取已启用币种 |
| `i18n.rate.v1.getCurrentFXRate` | POST | `/api/i18n/rate/v1/getCurrentFXRate` | 获取实时汇率 |
| `i18n.rate.v1.getPeriodFXRate` | POST | `/api/i18n/rate/v1/getPeriodFXRate` | 获取期间汇率 |
| `i18n.rate.v1.getTargetDateFXRate` | POST | `/api/i18n/rate/v1/getTargetDateFXRate` | 获取指定日期汇率 |

## integration（2）

| id | 方法 | 路径 | 说明 |
| --- | --- | --- | --- |
| `intiascore.v1.doSync` | POST | `/api/intiascore/v1/doSync` | 档案集成归档同步 |
| `open_intunifytodo.server_engine.receiveRequestInfo` | POST | `/api/open_intunifytodo/server_engine/receiveRequestInfo` | 接收流程数据 |

## meeting（23）

| id | 方法 | 路径 | 说明 |
| --- | --- | --- | --- |
| `api.calendar.openapi.v1.updateById` | POST | `/api/api/calendar/openapi/v1/updateById` | 修改日程 |
| `calendar.openapi.v1.batchUpdateAgenda` | POST | `/api/calendar/openapi/v1/batchUpdateAgenda` | 批量修改日程字段 |
| `calendar.openapi.v1.createAgenda` | POST | `/api/calendar/openapi/v1/createAgenda` | 创建日程 |
| `calendar.openapi.v1.deleteById` | POST | `/api/calendar/openapi/v1/deleteById` | 删除日程 |
| `calendar.openapi.v1.queryById` | POST | `/api/calendar/openapi/v1/queryById` | 根据id查询日程 |
| `calendar.openapi.v1.queryIndexAgenda` | POST | `/api/calendar/openapi/v1/queryIndexAgenda` | 查询我的日程 |
| `calendar.openapi.v1.querySearchAgenda` | POST | `/api/calendar/openapi/v1/querySearchAgenda` | 获取当前登录人有权限的日程 |
| `calendar.openapi.v1.queryTypes` | POST | `/api/calendar/openapi/v1/queryTypes` | 查询日程类型 |
| `calendar.openapi.v1.queryUrgency` | POST | `/api/calendar/openapi/v1/queryUrgency` | 查询日程紧急程度 |
| `meeting.meetingOpenApi.addMeeting` | POST | `/api/meeting/meetingOpenApi/addMeeting` | 新建会议 |
| `meeting.meetingOpenApi.cancelMeeting` | POST | `/api/meeting/meetingOpenApi/cancelMeeting` | 取消会议 |
| `meeting.meetingOpenApi.changeMeeting` | POST | `/api/meeting/meetingOpenApi/changeMeeting` | 变更会议 |
| `meeting.meetingOpenApi.downLoadOrcode` | POST | `/api/meeting/meetingOpenApi/downLoadOrcode` | 下载二维码 |
| `meeting.meetingOpenApi.getGatewayNewMeetingPortal` | POST | `/api/meeting/meetingOpenApi/getGatewayNewMeetingPortal` | 获取门户最新会议 |
| `meeting.meetingOpenApi.getMeetingInfoList` | POST | `/api/meeting/meetingOpenApi/getMeetingInfoList` | 查询会议列表 |
| `meeting.meetingOpenApi.getQrcode` | POST | `/api/meeting/meetingOpenApi/getQrcode` | 获取二维码 |
| `meeting.meetingOpenApi.getRoomUsageEvents` | POST | `/api/meeting/meetingOpenApi/getRoomUsageEvents` | 会议室使用情况（V2） |
| `meeting.meetingOpenApi.meetingChkRoom` | POST | `/api/meeting/meetingOpenApi/meetingChkRoom` | 会议室冲突检测 |
| `room.v2.createRoom` | POST | `/room/v2/createRoom` | 新建会议室 |
| `room.v2.queryEvents` | POST | `/room/v2/queryEvents` | 会议室使用情况 |
| `room.v2.queryRooms` | POST | `/room/v2/queryRooms` | 查询会议室 |
| `room.v2.softDeleteRoom` | POST | `/room/v2/softDeleteRoom` | 删除会议室 |
| `room.v2.updateRoom` | POST | `/room/v2/updateRoom` | 编辑会议室 |

## message（10）

| id | 方法 | 路径 | 说明 |
| --- | --- | --- | --- |
| `mail.send` | POST | `/api/mail/send/v1/sendInternalMail` | 发送内部邮件 |
| `mc.msg.deleteMsg` | POST | `/api/mc/msg/deleteMsg` | 删除消息 |
| `mc.msg.sendMarketingSms` | POST | `/api/mc/msg/sendMarketingSms` | 发送营销短信接口 |
| `message.mark` | POST | `/api/mc/msg/markMsg` | 标记消息 |
| `message.placards` | POST | `/api/placard/v1/allDatas` | 通知公告数据查询 |
| `message.send` | POST | `/api/mc/msg/sendMsg` | 发送消息 |
| `message.waitList` | POST | `/api/my/workWait/queryWorkWaitList` | 查询待办接口 |
| `my.watch.batchAddWatch` | POST | `/api/my/watch/batchAddWatch` | 批量添加关注 |
| `my.watch.batchCancelWatch` | POST | `/api/my/watch/batchCancelWatch` | 批量取消关注 |
| `my.watch.queryAllWatch` | POST | `/api/my/watch/queryAllWatch` | 查询关注列表 |

## misc（1）

| id | 方法 | 路径 | 说明 |
| --- | --- | --- | --- |
| `user.v3.findAllUsers` | GET | `/user/v3/findAllUsers` | 开放平台几种认证方式使用说明 |

## org（31）

| id | 方法 | 路径 | 说明 |
| --- | --- | --- | --- |
| `department.v2.create` | POST | `/department/v2/create` | 新增部门 |
| `department.v2.delete` | POST | `/department/v2/delete` | 删除部门 |
| `department.v2.findUpdateDepartment` | POST | `/department/v2/findUpdateDepartment` | 按更新时间查询部门信息 |
| `department.v2.update` | POST | `/department/v2/update` | 修改部门 |
| `grade.v2.list` | GET | `/grade/v2/list` | 获取职级列表（V2） |
| `hrm.restful.disableDepartment` | POST | `/api/hrm/restful/disableDepartment` | 停用部门 |
| `hrm.restful.enableDepartment` | POST | `/api/hrm/restful/enableDepartment` | 启用部门 |
| `hrm.restful.rehireEmployee` | POST | `/api/hrm/restful/rehireEmployee` | 人员返聘 |
| `org.allUsers` | GET | `/user/v3/findAllUsers` | 查询所有人员 |
| `org.deptGet` | GET | `/department/v2/get` | 查询部门 |
| `org.deptList` | GET | `/department/v2/list` | 查询部门列表 |
| `org.deptUsers` | GET | `/user/v3/departmentUsers` | 获取部门成员信息 |
| `org.employeeQuery` | POST | `/api/hrm/restful/queryEmployee` | 人员查询-高级搜索 |
| `org.syncDept` | POST | `/api/hrm/restful/syncDepartment` | 同步部门 |
| `org.syncEmployee` | POST | `/api/hrm/restful/syncEmployee` | 同步人员 |
| `org.syncExtra` | POST | `/api/hrm/restful/syncExtra` | 同步兼职信息 |
| `org.syncPosition` | POST | `/api/hrm/restful/syncPosition` | 同步岗位 |
| `org.syncSubcompany` | POST | `/api/hrm/restful/syncSubcompany` | 同步分部 |
| `org.tree` | POST | `/api/hrm/restful/queryOrg` | 组织查询（含分部、部门）-高级搜索 |
| `org.userGet` | GET | `/user/v3/get` | 获取成员信息 |
| `position.v2.list` | GET | `/position/v2/list` | 查询岗位列表（V2） |
| `user.v2.delete` | POST | `/user/v2/delete` | 离职人员 |
| `user.v2.updateUser` | POST | `/user/v2/updateUser` | 修改人员（V2） |
| `user.v3.createUser` | POST | `/user/v3/createUser` | 新增人员 |
| `user.v3.findAllPermanentlyDeleteUsers` | GET | `/user/v3/findAllPermanentlyDeleteUsers` | 查询所有彻底删除人员id接口（V3） |
| `user.v3.findUpdateUser` | GET | `/user/v3/findUpdateUser` | 按更新时间查询人员信息 |
| `user.v3.findUser` | GET | `/user/v3/findUser` | 查询人员 |
| `user.v3.findUserByWechatUserId` | GET | `/user/v3/findUserByWechatUserId` | 根据企业微信ID查找人员（V3） |
| `user.v3.updateUser` | POST | `/user/v3/updateUser` | 修改人员（V3） |
| `user.v4.createUser` | POST | `/user/v4/createUser` | 新增人员（V4） |
| `user.v4.queryUserInfoFields` | GET | `/user/v4/queryUserInfoFields` | 查询人事档案自定义字段（V4） |

## project（27）

| id | 方法 | 路径 | 说明 |
| --- | --- | --- | --- |
| `mainline.v2.create` | POST | `/mainline/v2/create` | 新增项目 |
| `mainline.v2.delete` | POST | `/mainline/v2/delete` | 删除项目 |
| `mainline.v2.info` | GET | `/mainline/v2/info` | 查询项目 |
| `mainline.v2.mineInfo` | POST | `/mainline/v2/mineInfo` | 查询我的项目 |
| `mainline.v2.queryFormInfoByMainlineGroup` | GET | `/mainline/v2/queryFormInfoByMainlineGroup` | 根据项目分类ID查询自定义字段 |
| `mainline.v2.queryMainlineCategories` | GET | `/mainline/v2/queryMainlineCategories` | 查询项目分类 |
| `mainline.v2.queryMainlineRelevances` | POST | `/mainline/v2/queryMainlineRelevances` | 查询项目关联事项 |
| `mainline.v2.queryMainlines` | POST | `/mainline/v2/queryMainlines` | 查询团队项目 |
| `mainline.v2.queryMainlineTasks` | POST | `/mainline/v2/queryMainlineTasks` | 项目查询计划任务 |
| `mainline.v2.queryUpdateMainlines` | POST | `/mainline/v2/queryUpdateMainlines` | 按更新时间查询团队项目 |
| `mainline.v2.update` | POST | `/mainline/v2/update` | 修改项目 |
| `project.createTask` | POST | `/api/task/v3/create` | 任务新建接口（支持批量） |
| `project.taskStatusList` | POST | `/api/task/v3/status/changeableList` | 任务可变更状态列表查询接口（支持批量） |
| `project.updateTask` | POST | `/api/task/v3/update` | 任务更新接口（支持批量） |
| `task.v2.create` | POST | `/task/v2/create` | 新增任务 |
| `task.v2.delete` | POST | `/task/v2/delete` | 删除任务 |
| `task.v2.deleteRealWorkingTimes` | POST | `/task/v2/deleteRealWorkingTimes` | 删除工时 |
| `task.v2.fillRealWorkingTimes` | POST | `/task/v2/fillRealWorkingTimes` | 新增填报工时 |
| `task.v2.info` | GET | `/task/v2/info` | 查询任务 |
| `task.v2.mineInfo` | POST | `/task/v2/mineInfo` | 查询我的任务 |
| `task.v2.queryFormInfoByTaskType` | GET | `/task/v2/queryFormInfoByTaskType` | 根据任务类型ID查询自定义字段 |
| `task.v2.queryRealWorkingTimes` | POST | `/task/v2/queryRealWorkingTimes` | 查询团队实际工时 |
| `task.v2.queryTasks` | POST | `/task/v2/queryTasks` | 查询团队任务 |
| `task.v2.queryTaskTypes` | GET | `/task/v2/queryTaskTypes` | 查询任务类型 |
| `task.v2.queryUpdateTasks` | POST | `/task/v2/queryUpdateTasks` | 根据更新时间查询团队任务 |
| `task.v2.update` | POST | `/task/v2/update` | 修改任务 |
| `task.v2.updateRealWorkingTimes` | POST | `/task/v2/updateRealWorkingTimes` | 修改填报工时 |

## report（9）

| id | 方法 | 路径 | 说明 |
| --- | --- | --- | --- |
| `blog.v2.createBlog` | POST | `/blog/v2/createBlog` | 新建日报 |
| `blog.v2.queryBlog` | POST | `/blog/v2/queryBlog` | 查询日报 |
| `blog.v2.queryBlogStatistic` | POST | `/blog/v2/queryBlogStatistic` | 日报统计 |
| `blog.v2.queryDateBlog` | POST | `/blog/v2/queryDateBlog` | 按更新时间查询团队日报 |
| `blog.v2.updateBlog` | POST | `/blog/v2/updateBlog` | 编辑日报 |
| `workreport.v2.createWorkreport` | POST | `/workreport/v2/createWorkreport` | 新建报告 |
| `workreport.v2.queryWorkreport` | POST | `/workreport/v2/queryWorkreport` | 查询报告 |
| `workreport.v2.queryWorkreportSta` | POST | `/workreport/v2/queryWorkreportSta` | 报告统计 |
| `workreport.v2.updateWorkreport` | POST | `/workreport/v2/updateWorkreport` | 修改报告 |

## sso（3）

| id | 方法 | 路径 | 说明 |
| --- | --- | --- | --- |
| `oauth2.get_logintoken` | POST | `/oauth2/get_logintoken` | 获取本系统令牌 |
| `oauth2.getUserInfo` | POST | `/oauth2/getUserInfo` | 免登第三方-根据本系统token查询用户 |
| `sso.thirdAuth` | GET | `/api/bs/open/auth/third` | 开放平台免登套件 |

## workflow（105）

| id | 方法 | 路径 | 说明 |
| --- | --- | --- | --- |
| `workflow.all` | POST | `/api/workflow/list/paService/v1/getAllWorkflowRequestList` | 所有流程列表 |
| `workflow.approve` | POST | `/api/workflow/core/paService/v1/submitRequest` | 同意流程 |
| `workflow.core.paService.v1.addSignOperator` | POST | `/api/workflow/core/paService/v1/addSignOperator` | 加审 |
| `workflow.core.paService.v1.agreeRejectApply` | POST | `/api/workflow/core/paService/v1/agreeRejectApply` | 同意退回申请 |
| `workflow.core.paService.v1.batchGetRequestInfo` | GET | `/api/workflow/core/paService/v1/batchGetRequestInfo` | 批量获取流程基础信息 |
| `workflow.core.paService.v1.batchGetRequestUnOperator` | GET | `/api/workflow/core/paService/v1/batchGetRequestUnOperator` | 批量获取流程未操作者 |
| `workflow.core.paService.v1.batchManualAgent` | POST | `/api/workflow/core/paService/v1/batchManualAgent` | 批量委托接口 |
| `workflow.core.paService.v1.batchReject` | POST | `/api/workflow/core/paService/v1/batchReject` | 批量退回 |
| `workflow.core.paService.v1.batchSubmit` | POST | `/api/workflow/core/paService/v1/batchSubmit` | 批量提交 |
| `workflow.core.paService.v1.circulate` | POST | `/api/workflow/core/paService/v1/circulate` | 传阅 |
| `workflow.core.paService.v1.consul` | POST | `/api/workflow/core/paService/v1/consul` | 意见征询 |
| `workflow.core.paService.v1.consulBack` | POST | `/api/workflow/core/paService/v1/consulBack` | 征询收回 |
| `workflow.core.paService.v1.consulOver` | POST | `/api/workflow/core/paService/v1/consulOver` | 征询结束 |
| `workflow.core.paService.v1.consulReply` | POST | `/api/workflow/core/paService/v1/consulReply` | 征询回复 |
| `workflow.core.paService.v1.consulTurnTodo` | POST | `/api/workflow/core/paService/v1/consulTurnTodo` | 征询转办 |
| `workflow.core.paService.v1.consulWithNode` | POST | `/api/workflow/core/paService/v1/consulWithNode` | 流程意见征询指定节点 |
| `workflow.core.paService.v1.doCirculateBack` | POST | `/api/workflow/core/paService/v1/doCirculateBack` | 传阅收回 |
| `workflow.core.paService.v1.doForwardBack` | POST | `/api/workflow/core/paService/v1/doForwardBack` | 转发收回 |
| `workflow.core.paService.v1.doIntervenor` | POST | `/api/workflow/core/paService/v1/doIntervenor` | 干预流程 |
| `workflow.core.paService.v1.doTurnTodo` | POST | `/api/workflow/core/paService/v1/doTurnTodo` | 转办 |
| `workflow.core.paService.v1.dynamicCreateFreeNode` | POST | `/api/workflow/core/paService/v1/dynamicCreateFreeNode` | 动态加签 |
| `workflow.core.paService.v1.forward` | POST | `/api/workflow/core/paService/v1/forward` | 转发 |
| `workflow.core.paService.v1.getCirculateBackListData` | POST | `/api/workflow/core/paService/v1/getCirculateBackListData` | 获取传阅列表 |
| `workflow.core.paService.v1.getConsulBackList` | POST | `/api/workflow/core/paService/v1/getConsulBackList` | 获取征询列表 |
| `workflow.core.paService.v1.getFieldOption` | POST | `/api/workflow/core/paService/v1/getFieldOption` | 获取字段下拉框选项 |
| `workflow.core.paService.v1.getForwardBackListData` | POST | `/api/workflow/core/paService/v1/getForwardBackListData` | 获取转发列表 |
| `workflow.core.paService.v1.getMainRequestBySubRequestId` | POST | `/api/workflow/core/paService/v1/getMainRequestBySubRequestId` | 通过子流程获取主流程 |
| `workflow.core.paService.v1.getNextNodeInfo` | POST | `/api/workflow/core/paService/v1/getNextNodeInfo` | 获取下一节点信息 |
| `workflow.core.paService.v1.getNodeContextInfo` | POST | `/api/workflow/core/paService/v1/getNodeContextInfo` | 根据分类ID查询流程表 |
| `workflow.core.paService.v1.getNodeNotOperator` | POST | `/api/workflow/core/paService/v1/getNodeNotOperator` | 获取节点未操作者 |
| `workflow.core.paService.v1.getNodeOperator` | POST | `/api/workflow/core/paService/v1/getNodeOperator` | 获取节点操作者 |
| `workflow.core.paService.v1.getParallelRequestBySubRequestId` | POST | `/api/workflow/core/paService/v1/getParallelRequestBySubRequestId` | 通过子流程获取平行流程 |
| `workflow.core.paService.v1.getRejectNodes` | GET | `/api/workflow/core/paService/v1/getRejectNodes` | 获取可退回节点 |
| `workflow.core.paService.v1.getRequestFlowChart` | GET | `/api/workflow/core/paService/v1/getRequestFlowChart` | 获取流程图链接 |
| `workflow.core.paService.v1.getRequestInfo` | POST | `/api/workflow/core/paService/v1/getRequestInfo` | 获取流程基础信息 |
| `workflow.core.paService.v1.getRequestNextOperator` | GET | `/api/workflow/core/paService/v1/getRequestNextOperator` | 获取下一节点操作者信息 |
| `workflow.core.paService.v1.getRequestStatus` | GET | `/api/workflow/core/paService/v1/getRequestStatus` | 获取流程状态 |
| `workflow.core.paService.v1.getSubRequestByMainRequestId` | POST | `/api/workflow/core/paService/v1/getSubRequestByMainRequestId` | 通过主流程获取子流程 |
| `workflow.core.paService.v1.getSubRequestSetByWorkflowId` | POST | `/api/workflow/core/paService/v1/getSubRequestSetByWorkflowId` | 通过流程workflowId获取子流程设置 |
| `workflow.core.paService.v1.getTodoSenderInfo` | POST | `/api/workflow/core/paService/v1/getTodoSenderInfo` | 获取待办流程发送人数据 |
| `workflow.core.paService.v1.getTriSubRequestMenuSet` | POST | `/api/workflow/core/paService/v1/getTriSubRequestMenuSet` | 查询主流程某节点上的所有手动触发子流程设置 |
| `workflow.core.paService.v1.getWorkflowRequest` | GET | `/api/workflow/core/paService/v1/getWorkflowRequest` | 获取流程信息 |
| `workflow.core.paService.v1.judgeSubRequestAllArrived` | POST | `/api/workflow/core/paService/v1/judgeSubRequestAllArrived` | 判断子流程是否到达指定节点 |
| `workflow.core.paService.v1.judgeSubRequestAllEnd` | POST | `/api/workflow/core/paService/v1/judgeSubRequestAllEnd` | 判断子流程是否全部归档 |
| `workflow.core.paService.v1.manualAgentRequest` | POST | `/api/workflow/core/paService/v1/manualAgentRequest` | 委托 |
| `workflow.core.paService.v1.manualCC` | POST | `/api/workflow/core/paService/v1/manualCC` | 抄送 |
| `workflow.core.paService.v1.minusOperator` | POST | `/api/workflow/core/paService/v1/minusOperator` | 减审 |
| `workflow.core.paService.v1.newAgent` | POST | `/api/workflow/core/paService/v1/newAgent` | 新建委托接口 |
| `workflow.core.paService.v1.recoverAgent` | POST | `/api/workflow/core/paService/v1/recoverAgent` | 委托收回 |
| `workflow.core.paService.v1.refuseRejectApply` | POST | `/api/workflow/core/paService/v1/refuseRejectApply` | 拒绝退回申请 |
| `workflow.core.paService.v1.rejectApply` | POST | `/api/workflow/core/paService/v1/rejectApply` | 退回申请 |
| `workflow.core.paService.v1.requestSupervise` | POST | `/api/workflow/core/paService/v1/requestSupervise` | 催办 |
| `workflow.core.paService.v1.saveFormData` | POST | `/api/workflow/core/paService/v1/saveFormData` | 保存表单 |
| `workflow.core.paService.v1.submitToSender` | POST | `/api/workflow/core/paService/v1/submitToSender` | 流程提交给发送人 |
| `workflow.core.paService.v1.triggerSubRequest` | POST | `/api/workflow/core/paService/v1/triggerSubRequest` | 触发子流程 |
| `workflow.creatable` | POST | `/api/workflow/list/paService/v1/getCreateWorkflowList` | 前台可发起工作流列表 |
| `workflow.create` | POST | `/api/workflow/core/paService/v1/doCreateRequest` | 新增流程 |
| `workflow.createV2` | POST | `/api/workflow/core/paService/v2/doCreateRequest` | 新增流程 |
| `workflow.defList` | POST | `/api/workflow/pathdef/openapi/getBaseInfoByCondition` | 根据条件查询工作流基础信息 |
| `workflow.defNodes` | POST | `/api/workflow/pathdef/openapi/getNodeInfoByCondition` | 根据条件查询工作流节点信息，支持计算工作流开始节点、计算每个节点的下一个节点 |
| `workflow.delete` | POST | `/api/workflow/core/paService/v1/deleteRequest` | 删除流程 |
| `workflow.detail` | GET | `/api/workflow/core/paService/v1/getRequestOperatorInfo` | 获取流程流转数据 |
| `workflow.done` | POST | `/api/workflow/list/paService/v1/getHandledWorkflowRequestList` | 已办流程列表 |
| `workflow.doneCount` | POST | `/api/workflow/list/paService/v1/getHandledWorkflowRequestCount` | 已办流程数量 |
| `workflow.forceEnd` | POST | `/api/workflow/core/paService/v1/doForceOver` | 强制结束流程 |
| `workflow.forceWithdraw` | POST | `/api/workflow/core/paService/v1/doForceDrawBack` | 强制收回流程 |
| `workflow.list.paService.v1.addRequestShare` | POST | `/api/workflow/list/paService/v1/addRequestShare` | 添加共享 |
| `workflow.list.paService.v1.getAllWorkflowRequestCount` | POST | `/api/workflow/list/paService/v1/getAllWorkflowRequestCount` | 所有流程数量 |
| `workflow.list.paService.v1.getComingListData` | POST | `/api/workflow/list/paService/v1/getComingListData` | 即将到达的流程列表接口 |
| `workflow.list.paService.v1.getCreateWorkflowCount` | POST | `/api/workflow/list/paService/v1/getCreateWorkflowCount` | 用户前台可发起工作流程数量 |
| `workflow.list.paService.v1.getCreateWorkflowTypeList` | POST | `/api/workflow/list/paService/v1/getCreateWorkflowTypeList` | 前台可发起工作流类型列表 |
| `workflow.list.paService.v1.getCreateWorkflowTypeList#2` | POST | `/api/workflow/list/paService/v1/getCreateWorkflowTypeList` | 前台可发起工作流类型列表 |
| `workflow.list.paService.v1.getMonitorWorkflowRequestCount` | POST | `/api/workflow/list/paService/v1/getMonitorWorkflowRequestCount` | 根据人员id获取监控列表数量 |
| `workflow.list.paService.v1.getMonitorWorkflowRequestList` | POST | `/api/workflow/list/paService/v1/getMonitorWorkflowRequestList` | 根据人员id获取监控列表数据 |
| `workflow.log` | GET | `/api/workflow/core/paService/v1/getRequestLog` | 获取流程签字意见 |
| `workflow.mine` | POST | `/api/workflow/list/paService/v1/getMyWorkflowRequestList` | 我发起的流程列表 |
| `workflow.mineCount` | POST | `/api/workflow/list/paService/v1/getMyWorkflowRequestCount` | 我发起的流程数量 |
| `workflow.pathdef.openapi.getActiveWfId` | POST | `/api/workflow/pathdef/openapi/getActiveWfId` | 根据工作流id查询工作流活动版本id |
| `workflow.pathdef.openapi.getAllVersionWfId` | POST | `/api/workflow/pathdef/openapi/getAllVersionWfId` | 根据工作流id查询工作流所有版本id |
| `workflow.reject` | POST | `/api/workflow/core/paService/v1/rejectRequest` | 退回流程 |
| `workflow.saveRemark` | POST | `/api/workflow/core/paService/v1/saveRequestLog` | 保存流程签字意见 |
| `workflow.todo` | POST | `/api/workflow/list/paService/v1/getToDoWorkflowRequestList` | 待办流程列表 |
| `workflow.todoCount` | POST | `/api/workflow/list/paService/v1/getToDoWorkflowRequestCount` | 待办流程数量 |
| `workflow.v2.classify` | GET | `/workflow/v2/classify` | 查询流程分类 |
| `workflow.v2.getAllById` | GET | `/workflow/v2/getAllById` | 根据流程表单ID获取流程左侧菜单全部数据下的所有相关数据 |
| `workflow.v2.getFieldById` | GET | `/workflow/v2/getFieldById` | 根据流程表ID查询字段 |
| `workflow.v2.getFinfishData` | GET | `/workflow/v2/getFinfishData` | 根据人员ID查询已办审批数据 |
| `workflow.v2.getFormByCategoryId` | GET | `/workflow/v2/getFormByCategoryId` | 根据分类ID查询流程表 |
| `workflow.v2.getInfoByID` | GET | `/workflow/v2/getInfoByID` | 根据审批数据ID查询审批数据 |
| `workflow.v2.getTodoData` | GET | `/workflow/v2/getTodoData` | 根据人员ID查询待办审批数据 |
| `workflow.v2.queryChangedFlowsAllType` | POST | `/workflow/v2/queryChangedFlowsAllType` | 查询时间段内新增、更新、删除三种类型的审批数据列表 |
| `workflow.v2.queryChangedFlowsByType` | POST | `/workflow/v2/queryChangedFlowsByType` | 查询时间段内新增、更新、删除的审批数据列表 |
| `workflow.v2.queryChangedFormsAllType` | POST | `/workflow/v2/queryChangedFormsAllType` | 查询时间段内新增、更新、删除三种类型的的审批表列表 |
| `workflow.v2.queryChangedFormsByType` | POST | `/workflow/v2/queryChangedFormsByType` | 查询时间段内新增、更新、删除的审批表列表 |
| `workflow.v2.queryFlowFinishedByUsers` | POST | `/workflow/v2/queryFlowFinishedByUsers` | 根据人员ID列表查询已办流程数据 |
| `workflow.v2.queryFlowInfoByFlowIds` | POST | `/workflow/v2/queryFlowInfoByFlowIds` | 根据多个流程ID查询多份流程数据 |
| `workflow.v2.queryFlowTodoByUsers` | POST | `/workflow/v2/queryFlowTodoByUsers` | 根据人员ID列表查询待办流程数据 |
| `workflow.v2.queryFormFieldByFormIds` | POST | `/workflow/v2/queryFormFieldByFormIds` | 根据流程表ID列表查询表单字段 |
| `workflow.v2.queryStatCountAllType` | POST | `/workflow/v2/queryStatCountAllType` | 查询待办、已办、我提交类型统计总数 |
| `workflow.v2.queryStatCountByType` | POST | `/workflow/v2/queryStatCountByType` | 根据类型统计总数（待办、已办、我提交） |
| `workflow.v2.queryStatFlowByFormIds` | POST | `/workflow/v2/queryStatFlowByFormIds` | 根据审批表ID列表查询数据，分页返回 |
| `workflow.v2.queryStatFormDatasForFlow` | POST | `/workflow/v2/queryStatFormDatasForFlow` | 流程统计筛选接口 |
| `workflow.v2.update` | POST | `/workflow/v2/update` | 更新流程 |
| `workflow.v3.getAllById` | GET | `/workflow/v3/getAllById` | 根据流程表单ID获取流程左侧菜单全部数据下的所有相关数据（支持高级搜索） |
| `workflow.withdraw` | POST | `/api/workflow/core/paService/v1/withdrawRequest` | 撤回流程 |
