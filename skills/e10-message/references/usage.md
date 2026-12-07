# 消息与通知细节

## 一、sendMsg 结构

```json
{
  "title": "标题",
  "text": "正文",
  "sender": { "tenantKey": "all_teams", "employeeId": 10000, "name": "智能助手" },
  "recivers": [{ "employeeId": 10001, "name": "张三" }],
  "eventId": 8,
  "moduleId": 111,
  "entity": { "id": "事项ID", "name": "事项名称", "pcUrl": "...", "h5Url": "..." }
}
```

- `recivers` 是**数组**，可多人；每人只需 `employeeId` + `name`。
- `userType: "JOB_NUM"` 时 `employeeId` 可传工号（需版本支持）。
- `sender.tenantKey` 是团队标识：多团队环境必须用当前团队的值，否则消息发不出去或落到别的团队。
- `eventId` / `moduleId` 决定消息在消息中心的归类与图标，沿用系统既有值最稳。

## 二、消息卡片跳转

`entity.pcUrl` 一般形如：

```text
https://oa.example.com/spa/workflow/static4form/index.html#/main/workflow/req?requestid=<requestId>
```

`h5Url` 用于移动端，可省略（系统会按 pcUrl 兜底）。

## 三、回执与状态

| 操作 | 接口 | 说明 |
| --- | --- | --- |
| 标记已读 | `message.mark` | 参数含消息 id 与状态 |
| 删除 | `mc.msg.deleteMsg` | 不可恢复 |
| 待办列表 | `message.waitList` | 消息中心视角的待办 |
| 关注 | `my.watch.batchAddWatch` | 关注事项变更提醒 |

## 四、通知公告

```bash
e10 api call message.placards --param current=1 --param pageSize=10
```

返回列表含 `id`、`title`、`publishTime`、`publisher`。正文可能含 HTML，回复时转成纯文本摘要。

## 五、常见问题

| 现象 | 原因 |
| --- | --- |
| 发送成功但收不到 | `tenantKey` 不匹配当前团队；或接收人 ID 不属于该团队 |
| 卡片点不开 | `pcUrl` 域名与 OA 实际访问地址不一致 |
| `参数错误` | 用了 `sender.employeeId` 这种扁平 key，应为嵌套对象 |
| 901/900001 | 频率限制，串行 + 间隔发送 |
| 附件发不出 | 消息接口不支持附件，改走邮件或事项链接 |

## 六、合规

- 消息内容不得包含密码、令牌、身份证等敏感信息。
- 群发前确认名单人数与内容，避免误发全员。
- 涉及对外（邮件/短信）时，必须由用户明确发起。
