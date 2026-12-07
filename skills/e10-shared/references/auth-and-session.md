# 授权与会话

> 详细的认证协议与网关接口见 `docs/AUTH.md`；本文只给 Agent 必须遵守的操作口径。

## 一、授权状态判断（唯一方式）

只能通过 CLI 命令判断，**禁止**读取 `~/.e10-mcp` 目录：

```bash
e10 auth status --json          # 是否登录、令牌有效期、当前身份
e10 doctor                      # 环境、profile、凭据完整性
e10 config show --json          # 当前环境配置（密钥默认脱敏）
```

`auth status --no-check` 只做本地诊断，不主动触发登录；业务命令才会校验令牌。

## 二、默认登录流程（一键连接）

1. 只向用户要 OA 地址。域名即可，省略协议时补 `https://`。
2. 用浏览器工具打开 `<BASE>/login`，让**用户自己输入账号密码**；Agent 不替填、不读取密码。
3. 登录成功后在浏览器上下文自动探测系统类型、读取或创建应用凭据。
4. 把凭据交给 CLI 写入本机配置：

```bash
e10 config init --base-url <BASE> --oauth-protocol native \
  --app-key <client_id> --app-secret <client_secret>
e10 auth login
e10 auth status --check
```

详见 `../e10-connect/SKILL.md`。**全程不向用户索要 corpid / app_key / app_secret / appid / spk**。

## 三、无人值守 / CI

```bash
e10 config init --base-url <BASE> --oauth-protocol native \
  --app-key <client_id> --app-secret <client_secret>
e10 auth login --direct       # 仅换应用令牌，不打开浏览器
```

## 四、多身份

一个账号可能对应多个人员档案。解析出多个时不猜：

```bash
e10 auth identity              # 列出身份，* 为当前
e10 auth identity use <序号|账号|userid>
e10 --as <账号|userid> workflow todo    # 单次指定，不改默认
```

## 五、环境隔离

多套 OA 用 `--profile <名称>` 区分；未指定时用 `config.current`。
域名会自动派生环境名，互不覆盖。

## 六、禁止事项

- 不读取、打印、复制、解析任何认证文件或 Cookie。
- 不要求用户粘贴 ETEAMSID、Token、app_secret。
- 不在拿到域名前反复重试业务命令。
- 不用另一个 CLI 的登录态替代本 CLI 的判断。
