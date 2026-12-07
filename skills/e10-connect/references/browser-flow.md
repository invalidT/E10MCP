# 一键连接：浏览器操作要点

## 会话约定

- 用有头浏览器（客户需要亲自看到登录页并输入账密）。
- **全程只用一个浏览器会话**：登录、探测、抓凭据都在这个上下文里，cookie 才不会丢。
- 每个 Bash 命令结束后会话可能断开，务必在**同一条命令**里完成"打开 → 登录等待 → 探测 → 抓取"，
  或用 persistent profile（`playwright-cli -s=e10 open --persistent`）。

## 标准动作

```
1. 打开 <BASE>/login，确认出现账号/密码输入框
2. 暂停，等客户在窗口里输入并提交（不要替客户填密码）
3. 轮询等待 URL 离开 /login，或出现主页元素
4. 在 page 上下文里 fetch 固定探测路径（见 endpoints.md）
5. 进入管理页，从 DOM / XHR 响应里读凭据
```

判断是否登录成功：
```js
await page.waitForURL(u => !String(u).includes('/login'), { timeout: 120000 })
```
给客户 1-2 分钟；超时就再问一次是否已完成，不要自动重试登录。

## 关键：React 登录表单必须用原生 setter 填值（实测）

E10 登录页是 React 应用。`playwright-cli fill()` 只改 DOM value，**不会触发 React 的 state 更新**，
点登录不会发请求。必须用原生 setter + `input` 事件：

```js
await page.evaluate(() => {
  const set = (el, v) => {
    const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    s.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  set(document.querySelector('input[type=text]'), account);
  set(document.querySelector('input[type=password]'), password);
});
await page.waitForTimeout(1000);   // 等 React state 稳定
await page.locator('button').filter({ hasText: '登录' }).click();
```

验证登录是否真的发出请求：监听 `/papi/passport/login/pclogin`（E10）或
`/api/hrm/login/checkLogin`（E9）的 POST。有请求且 URL 跳离 `/login` 即成功。
注意判断"填值是否生效"时，除了读 `el.value`，还要确认 React 事件已触发。

## 页面脚本异常（按钮点不动）

症状：填完账密点"登录"没反应，URL 不变，控制台有静态资源 404（
常见于自定义登录皮肤引用了失效的 `jquery.min.js`）。

处置顺序：
1. 用 `page.route('**/<坏文件名>', ...)` 精确匹配该 URL（模糊匹配可能不生效），
   `route.fulfill` 返回 CDN 的 jQuery；导航前设置，导航后用 `typeof window.jQuery === 'function'` 验证；
2. 若 jQuery 已加载但仍点不动，多半是 React 填值问题，按上面"React 原生 setter"一节处理；
3. 仍无效则**绕开页面 JS**，直接复现登录请求：
   - 定位登录接口（E10 前端为 `POST /papi/passport/login/pclogin`，E9 为 `POST /api/hrm/login/checkLogin`）；
   - 密码字段通常经 RSA 公钥加密，公钥在页面全局 `window.passport_runInfo.publicKey`；
   - 在 page 上下文里调用页面自带的加密函数组装请求，避免自己实现加密；
   - 用 `page.evaluate` 发请求，cookie 由浏览器自动携带；
3. 注意：此路径仅用于让**客户自己登录后**恢复会话，技能不得读取或记录密码明文。

## 读取凭据的两种来源

1. **XHR 响应**：监听管理页加载时的网络响应，从 JSON 里取 `client_id`/`client_secret`。
2. **DOM 文本**：管理页列表/详情页通常明文展示应用标识与密钥，用 locator 读取。

无论哪种，读到后立即写入 CLI profile，并从上下文丢弃，不要打印到终端或对话。

## 常见坑

| 现象 | 原因 | 处置 |
| --- | --- | --- |
| 探测接口返回登录页 HTML | 登录态没生效或已过期 | 回登录步骤重新登录 |
| 管理页 404 | 版本路径不同 | 按 endpoints.md 的候选路径逐个试 |
| 读到的应用无权限 | 选错应用 | 选状态为启用、权限最全的；有歧义列应用名让客户选 |
| 换令牌报 1005 | 回调地址未注册 | 用网关地址 `/oauth/callback` 重建应用或注册白名单 |
