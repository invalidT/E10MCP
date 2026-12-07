# 接口速查：message（10 个）

> 由 `tools/build-skills.mjs` 从 `catalog/catalog.json`（官方文档 v10.0.2501.01）自动生成，请勿手工修改。
> 调用方式：`e10 api call <接口 id> --input-json '{"参数":"值"}'`；参数细节用 `e10 api schema <接口 id>` 查看。
> 认证参数（access_token / access_name / access_pwd / corpid / secret_key）由 CLI 自动注入，不要传入。

| 接口 id | 方法 | 路径 | 说明 | 主要必填参数 |
| --- | --- | --- | --- | --- |
| `mail.send` | POST | `/api/mail/send/v1/sendInternalMail` | 发送内部邮件 | fromid、toids、subject、content |
| `mc.msg.deleteMsg` | POST | `/api/mc/msg/deleteMsg` | 删除消息 | operator、employeeId、tenantKey、msgId |
| `mc.msg.sendMarketingSms` | POST | `/api/mc/msg/sendMarketingSms` | 发送营销短信接口 | moduleId、eventId、sender、sender.employeeId、sender.name、sender.tenantKey、phones |
| `message.mark` | POST | `/api/mc/msg/markMsg` | 标记消息 | operator、employeeId、tenantKey、msgIds |
| `message.placards` | POST | `/api/placard/v1/allDatas` | 通知公告数据查询 | userid（可自动注入） |
| `message.send` | POST | `/api/mc/msg/sendMsg` | 发送消息 | text、title、sender.tenantKey、sender.employeeId、sender.name、eventId、moduleId、recivers、entity.id、entity.name |
| `message.waitList` | POST | `/api/my/workWait/queryWorkWaitList` | 查询待办接口 | creator、orderType、pageSize、pageNo、dealStatue |
| `my.watch.batchAddWatch` | POST | `/api/my/watch/batchAddWatch` | 批量添加关注 | entityIds、module、userid（可自动注入） |
| `my.watch.batchCancelWatch` | POST | `/api/my/watch/batchCancelWatch` | 批量取消关注 | entityIds、module、userid（可自动注入） |
| `my.watch.queryAllWatch` | POST | `/api/my/watch/queryAllWatch` | 查询关注列表 | pageSize、pageNo、orderType、creater |
