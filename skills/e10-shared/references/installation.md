# 安装与命令可用性

## 一、先判断「没装」还是「不在 PATH」

```bash
e10 --version
# 退出码 127 或 command not found 时才进入下面排查
```

1. 检查全局 bin 是否已有可执行文件：

```bash
# macOS / Linux
ls -l "$(npm config get prefix)/bin/e10"

# Windows PowerShell
npm config get prefix
Test-Path "$(npm config get prefix)\e10.cmd"
```

2. 如果文件存在，只是命令找不到 → 把 npm 全局 bin 目录加入 PATH，**不要重装**：

```bash
# macOS / Linux（写入 ~/.zshrc 或 ~/.bashrc）
export PATH="$(npm config get prefix)/bin:$PATH"

# Windows PowerShell（当前用户永久生效）
$p = npm config get prefix
[Environment]::SetEnvironmentVariable("Path", $env:Path + ";$p", "User")
```

3. 如果文件不存在 → 安装：

```bash
# 方式 A：从本仓库安装（推荐，离线可用）
cd D:/公司文件/智能工具/E10_MCP
npm link                 # 等价于 npm install -g .，会注册 e10 / e10-mcp 两个命令

# 方式 B：直接把仓库目录加入 PATH，用 node 直接跑
node D:/公司文件/智能工具/E10_MCP/bin/e10.js --version
```

`npm link` 失败（权限/EACCES）时，不要加 `sudo`，改用方式 B，或执行
`npm link --prefix <有写权限的目录>` 后把该目录加入 PATH。

## 二、安装后验证

```bash
e10 --version     # 应输出 e10-mcp 1.0.0（接口目录 10.0.2501.01，406 个接口）
e10 doctor
e10 api groups
```

- `接口目录缺失` → 在仓库目录执行 `npm run catalog`（依赖 `D:/公司文件/开放平台文档/开放平台接口文档汇总_10.0.2501.01.md`）；
  文档换了路径时：`node tools/build-catalog.mjs --doc "<新路径>"`。
- Node 版本需 >= 18（CLI 使用内置 fetch / FormData）。

## 三、首次登录（只做一次）

```bash
e10 --base-url oa.example.com auth login   # 只给域名：自动识别 E9/E10 → 跳 OA 授权页
e10 auth status                            # 确认登录方式、当前身份
```

- 协议可省略（自动补 `https://`）；系统类型自动识别，不用选；
- 登录在 **OA 自己的页面**完成，页面默认只问一个域名；
- 一个账号关联多个身份时，登录页会让你点选，命令行也会提示 `e10 auth identity use <序号>`；
- 会话写在 `~/.e10-mcp`，之后的 CLI、对话里的智能体、MCP 客户端都复用，不需要重复登录。

在 WorkBuddy 里点「连接」时命令为 `e10 --is-connector true auth login`：
CLI 输出 `http://127.0.0.1:<port>/login?...`，客户端打开后页面立刻跳到 OA 授权页。

## 四、MCP 方式接入

宿主支持 MCP 时，用 stdio 方式启动，无需授权页：

```json
{
  "mcpServers": {
    "e10": {
      "command": "node",
      "args": ["D:/公司文件/智能工具/E10_MCP/bin/e10-mcp.js"]
    }
  }
}
```

MCP 暴露 5 个工具：`e10_auth_status`、`e10_config_list`、`e10_api_search`、`e10_api_schema`、`e10_api_call`。
授权仍需先用 CLI 完成一次（`e10 auth login`），MCP 复用同一份 `~/.e10-mcp` 配置。
