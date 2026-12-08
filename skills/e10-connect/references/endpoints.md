# 一键连接：固定请求路径清单

所有路径都相对于客户给的 `<BASE>`（OA 根地址，不带 `/api`）。
在**已登录的浏览器上下文**里用 `fetch` 访问，浏览器会自动携带登录态 cookie。

## 1. 系统类型探测

| 顺序 | 路径 | 方法 | 判定 |
| --- | --- | --- | --- |
| 1 | `/papi/sso/oauth2.0/authorize?client_id=probe&response_type=code` | GET | 302 或授权页 HTML → E10 集成中心原生 OAuth2 可用（优先） |
| 2 | `/oauth2/ip/getOpenIp` | GET | 业务 JSON → E10 开放平台在线（回退） |

判定逻辑：返回 `text/html` 且是登录页 → 登录态失效，重新登录；
返回业务 JSON 或 302 到业务页 → 登录态有效。

## 2. 凭据获取路径（按优先级逐个尝试）

### E10 集成中心原生 OAuth2
```
GET  /papi/sso/oauth2.0/authApp/list
GET  /papi/sso/oauth2.0/client/list
GET  /api/sso/authApp/list
GET  /api/hrm/resful/getAuthAppList
```
管理后台前端路由（从页面 DOM 或 XHR 读取，非直接 API）：
```
/wui/index.html#/main/ecp/authApp
/wui/index.html#/main/sso/authApp
/eteams/admin/authApp
```
列表项字段：`clientId` / `client_id` / `appKey`、`clientSecret` / `client_secret` / `appSecret`、`status`。
只取 `status` 为「已发布 / 启用 / 1 / true」的项。

### E10 开放平台
```
GET /oauth2/app/list
GET /api/ec/dev/auth/app/list
```
开放平台后台前端路由：
```
/wui/index.html#/main/ecp/openPlatform/apps
/oauth2/admin/apps
```
读取字段：`appKey`、`appSecret`、`corpid`（corpid 也可能在页面全局 `window.__CORPID__` 或开发者资料区）。

## 3. 新建应用（读到已有应用失败时）

若管理页面提供「新建」按钮，在浏览器里点选：
- 协议：OAuth2 / 认证应用
- 授权类型：授权码（authorization_code）
- 回调地址：`<网关>/oauth/callback`（网关默认 `http://127.0.0.1:17680`）

创建后从详情页读取凭据。**注意**：新建应用可能需要管理员权限；若当前账号无权限，
不要反复尝试，直接请客户用管理员账号登录浏览器再试（仍不索要凭据本身）。

## 4. 凭据 → 令牌

| 协议 | 换令牌路径 | 关键参数 |
| --- | --- | --- |
| E10 原生 授权码 | `POST /papi/sso/oauth2.0/accessToken` | `grant_type=authorization_code`, `client_id`, `client_secret`, `code` |
| E10 原生 密码 | 同上 | `grant_type=password`, `client_id`, `client_secret`, `username`, `password` |
| E10 开放平台 | `POST /oauth2/access_token` | `app_key`, `app_secret`, `grant_type=authorization_code`, `code` |
| E10 开放平台 本系统令牌 | `POST /oauth2/get_logintoken` | `app_key`, `app_security`, `account`（+可选 `authType`） |

上层统一走 `e10 auth login` / `e10 config init`，不要手工拼这些请求。

## 新版 E10（eteams 门户）特别注意

实测某些 E10（如 10.0.2501.01 + 智能体门户）：登录后跳 `/portal/view/<id>` 而非 `/wui/index.html`，
前端接口前缀是 `/api/...`，管理路由不是 `#/main/ecp/...`。此时：

- 上面列的 `authApp/list` 等旧路径会全部 404，**不要反复试**；
- 正确做法：在已登录浏览器里点菜单（如「更多应用」「服务中心」「应用设置」），
  同时监听所有 XHR/fetch，从真实请求里反推管理接口路径，再从响应或 DOM 读凭据；
- 本环境实测到的 XHR 前缀形如 `/api/portal/...`、`/api/bs/...`、`/api/auth/menu/check-permission`，
  说明新版把开放平台能力也收敛到了 `/api/` 前缀下；
- 若当前账号无管理权限（页面提示"请登录租户管理平台"等），换管理员账号登录浏览器，仍不索要凭据本身。

## 门户内部业务接口（实测固化，2026-12-07）

以下路径在真实新版 E10（10.0.2501.01）登录态下实测有效：**cookie 会话直调即可，
无需 app 凭据**。前提：浏览器登录态有效（`credentials: 'include'`）。这是
"凭据抓取失败时的可用降级路径"——业务数据照样能拿。

| 用途 | 方法与路径 | 入参 | 取数位置 |
| --- | --- | --- | --- |
| 应用全部菜单 | `GET /api/cusapp/app/allMenus?appId=workflow&terminalType=PC` | appId | 数组元素 `menuName` / `pageId`（如"提交申请"→`/newflow`） |
| **可建流程全量** | `POST /api/workflow/list/newflow/getNewFlowListData` | `{"wfpBelongTypeCode":"1","loadOfsFlow":1,"clientCtrl":1}` | `data.listData`（88 条，字段 `workflowname`/`workflowid`/`type`）+ `data.newFlowITreeData`（分类树） |
| 常用流程 | `POST /api/workflow/list/wfcenter/getQuickApplyListData` | `{}` | `data.newFlowDatas.usedtodo` |
| 待办统计/列表 | `POST /api/workflow/list/wfcenter/getTodoCenterCounts`、`getTodoCenterListData` | 见页面请求 | - |
| 首页流程统计 | `POST /api/workflow/report/homepage/getSummaryDatas` | 见页面请求 | - |

页面路由：提交申请页 `/workflow/newflow`；流程中心 `/workflow/list/center`。
前端路由跳转规律：菜单 `pageId` 拼在 `/workflow` 应用前缀后。

**索引原则（重要）**：抓包得到的路径必须当次回写进本文件，逐条注明环境版本、
入参原文、取数位置——下次遇到同类环境直接查表调用，不再现场摸索。
若当前环境版本不同，仍按上面"新版 E10"小节的方法监听 XHR 反推，再回写。

## eBuilder 建模应用（环境包仓库，实测 2026-12-08）

环境包仓库载体 = 一个专用 eBuilder 空应用（如 `EnvPack`）+ 一张数据表。
应用与表单的 ID 从表单设计器 URL 获取（逐位精确抄录，位数不同会报"应用不存在"）：

```
/sp/ebdform/formbuilder/<formId>?appId=<appId>&formType=create
```

实测有效接口（本环境 tenantKey=`tqrw3isc07`）：

| 用途 | 路径 | 实测可用入参 | 关键发现 |
| --- | --- | --- | --- |
| 应用详情 | `GET /api/bs/ebuilder/app/info?id=<appId>` | 仅 id | 返回 name/creator/tenantKey/docDirId |
| 字段列表 | `POST /api/ebuilder/form/dataset/v1/getFields` | `{"objId":"<formId>","tenantKey":"<tk>"}` | **tenantKey 必填**（catalog 未标注）；**不要加 isReturnDetail**，加了反而报"参数错误"；返回 `data.mainFields` |
| 查数据 | `POST /api/ebuilder/form/dataset/v1/getAllData` | `{"datajson":{"header":{...},"tenantKey":...}}` | datajson 内需 `header`；catalog 只写 Object 无结构，需按此格式探 |
| 写数据 | `POST /api/ebuilder/form/dataset/v1/saveFormData` | `{"datajson":{...}}` | 同上 |

**注意**：getFields 可能只返回系统默认字段（name/creator/create_time/id 等），
自建字段（如 dataversion/datajson）若在建表后未保存/发布则查不到——
遇到这种情况先让管理员在表单设计器里保存并发布，再重查。

**三个 ID 的区别（踩坑根源，务必区分）**——以实测 EnvPack 为例：

| ID 类型 | 实测值 | 从哪拿 | 用途 |
| --- | --- | --- | --- |
| appId | `1346516511399198721` | 应用 build URL | 应用标识 |
| **表单模型 ID（objId）** | `1346517915685732354` | 表单管理页「表单模型ID」，或 `/sp/ebdapp/detail/<appId>/form/base/<id>` | **数据集接口 getFields/getAllData 的 objId 用这个** |
| 表单实例/设计器 ID | `1346517915685732357` | formbuilder URL | 表单设计器，别传给数据集接口 |

传错 ID 会报 `应用不存在` / `表单不存在`。**逐位核对，位数不同就是错的值**。
实测：`getAllData` 用表单模型 ID + `{userid, tenantKey, datajson:{header:{objId,tenantKey,userid}}}`
返回 `{"code":"0","msg":"success","data":{"datas":[]}}`，读取链路验证通过。
### 写入数据：用 `form/core/saveFormData`（**不是** dataset/v1/saveFormData）

**踩坑结论**：试了 10+ 轮的 `/api/ebuilder/form/dataset/v1/saveFormData` 是错误接口，
它始终报 `mainTable/datas 参数异常`。真正可用的写入接口是：

```
POST /api/ebuilder/form/form/core/saveFormData?formId=<表单实例ID>
```

必填 header（缺一不可，来自浏览器真实请求）：
`content-type: application/json;charset=UTF-8`、`ebbusinessid: <表单实例ID>`、
`eteamsid: <登录态 ETEAMSID>`、`langtype: zh_CN`、`timezoneoffset: -480`

请求体（实测 `code:200` 写入成功）：
```json
{
  "module": "ebuilderform",
  "customParam": {
    "objId": "<表单模型ID>", "name": "pack-<版本>", "firstDataName": "pack-<版本>",
    "dataStatus": "submit", "rightType": "0", "appId": "<appId>",
    "isFlowEnd": false, "customMarkClearedFieldIds": []
  },
  "appId": "<appId>", "permissionId": "",
  "formData": {
    "module": "ebuilderform",
    "dataDetails": [
      { "formField": { "id": "<数字fieldId>" }, "content": "1.0" },
      { "formField": { "id": "<数字fieldId>" }, "dataText": { "content": "<JSON字符串>" } }
    ],
    "client": "pc", "dataStatus": "submit",
    "form": { "id": "<表单实例ID>" },
    "formLayout": { "id": "<布局ID>" }, "multipleLayoutId": "<多布局ID>"
  }
}
```

- 短文本字段用 `content`，多行文本字段用 `dataText.content`；
- **自建字段的 fieldId 是数字串**（实测 `1346517988742119441`→dataversion、
  `...442`→datajson），必须用 `getFields` 返回的 `fieldId`，**不能用字段名**；
- 布局 ID 从 `customParam` 所在表单的设计器获取（实测 `...2465` / `...2466`）。

### 读取验证（已通过）

`POST /api/ebuilder/form/dataset/v1/getAllData`，body
`{userid, tenantKey, datajson:{header:{objId:<表单模型ID>,tenantKey,userid}}}` →
`j.data.datas[]`，每条含 `dataversion.value` / `datajson.value`（JSON 字符串完整保留）。
实测写入→读回闭环通过，证明 eBuilder 表单可作为环境包仓库（JSON 文本，非二进制 zip）。

**运行态页面的访问条件**：viewport URL 必须带全 `menuName`/`urlPageTitle`/`selectedId`
参数（照抄浏览器地址栏），缺参数会导致"应用不存在"。即便如此该环境仍偶发失败，
属环境问题；需要写入 schema 时优先在客户自己的浏览器里抓包。

**catalog 与实际的差异（必须记住）**：catalog 中 eBuilder 接口参数只列了
`access_token/userid/datajson`，**实际还必须传 tenantKey**；datajson 的内部结构
（header 等）文档完全没有，只能实测反推。这是 catalog 作为"基线底板"的典型局限，
印证了 ENV-PACK.md 里"环境包才是当前环境真值"的判断。

## 降级说明

若所有凭据路径都失败（例如应用列表接口在当前版本不存在）：
1. 不要猜测凭据、不要编造 client_id/secret；
2. 用一句话请客户在浏览器里"打开集成中心→认证应用管理，确认是否已有应用"，
   技能在旁观察页面，从 DOM 读取应用标识与密钥；
3. 客户仍未配置应用时，引导其在管理页新建，技能继续观察并读取。
   全程客户不需要把凭据发到对话里。
