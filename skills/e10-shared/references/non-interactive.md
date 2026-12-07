# 无图形界面 / 沙箱环境

## 一、判断当前环境

```bash
node -p "process.platform"     # win32 / darwin / linux
```

沙箱、CI、Web 容器、SSH 远程的共同特征：**CLI 与浏览器不在同一台机器 / 同一网络命名空间**，
本地回调地址（`127.0.0.1`）无法被外部浏览器访问。

## 二、浏览器登录的降级信号

出现下列任一输出，立即终止登录命令，**不要无界等待**：

- `Open browser login`
- `Waiting for authorization callback`
- `Could not open browser automatically`
- 登录类命令超过 180 秒仍未结束

## 三、处置顺序

1. **优先一键连接**：用浏览器工具（在智能体所在环境）打开 OA 登录页，
   让用户在浏览器窗口输入账密，抓登录态后交给 CLI 写入本机配置。见 `../e10-connect/SKILL.md`。
2. 浏览器与 CLI 同机且用户明确要求时，才运行 `e10 auth login`，并限时 300 秒。
3. 无人值守场景用参数直连：

```bash
e10 config init --base-url <BASE> --oauth-protocol native \
  --app-key <client_id> --app-secret <client_secret>
e10 auth login --direct
```

4. 保底方式：用户从已登录浏览器主动提供凭据，由 CLI 的 `e10 auth set-token` 接收。
   Agent 不得索取、展示或转述该值。

## 四、禁止事项

- 不把 `xiaoe_web_credential_unavailable` 之类的降级信号自动改成浏览器 OAuth。
- 不要求用户去本地终端重复执行命令（除非用户明确同意且 CLI 与浏览器同机）。
- 不切换域名、换认证方式反复试。
- 不对写操作自动重试。

## 五、反馈口径

登录失败时如实转述 CLI 的结构化错误（`error.type/subtype`），说明当前环境限制，
并给出上面三条可选路径，让用户决定，不代为选择。
