# 接口速查：integration（2 个）

> 由 `tools/build-skills.mjs` 从 `catalog/catalog.json`（官方文档 v10.0.2501.01）自动生成，请勿手工修改。
> 调用方式：`e10 api call <接口 id> --input-json '{"参数":"值"}'`；参数细节用 `e10 api schema <接口 id>` 查看。
> 认证参数（access_token / access_name / access_pwd / corpid / secret_key）由 CLI 自动注入，不要传入。

| 接口 id | 方法 | 路径 | 说明 | 主要必填参数 |
| --- | --- | --- | --- | --- |
| `intiascore.v1.doSync` | POST | `/api/intiascore/v1/doSync` | 档案集成归档同步 | channelIds、requestIds |
| `open_intunifytodo.server_engine.receiveRequestInfo` | POST | `/api/open_intunifytodo/server_engine/receiveRequestInfo` | 接收流程数据 | syscode、flowid、requestname、workflowname、nodename、createdatetime、receiver、receivedatetime、isremark、viewtype、receivets、workflowcode |
