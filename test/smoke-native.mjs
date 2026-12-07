/**
 * E10 集成中心原生 OAuth2（oauthProtocol=native）端到端联调。
 * 验证：授权 URL 为 /papi/sso/oauth2.0/authorize?client_id=...、浏览器回调换票、
 *      /papi/sso/oauth2.0/profile 解析身份、会话落库。
 * 运行：node test/smoke-native.mjs
 */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startMock } from './mock-oa.mjs';

const execFileAsync = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, 'bin', 'e10.js');

const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'e10-native-test-'));
const env = { ...process.env, E10_MCP_HOME: HOME, E10_JSON_ERRORS: '1', NO_COLOR: '1' };

let pass = 0;
let fail = 0;
async function step(name, fn) {
  try {
    await fn();
    pass += 1;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    fail += 1;
    console.log(`  ✗ ${name}\n      ${e.message.split('\n').slice(0, 5).join('\n      ')}`);
  }
}
async function cli(args) {
  try {
    const { stdout, stderr } = await execFileAsync(process.execPath, [BIN, ...args], { env, cwd: ROOT, maxBuffer: 10 * 1024 * 1024 });
    return { code: 0, stdout, stderr };
  } catch (e) {
    return { code: e.code || 1, stdout: e.stdout || '', stderr: e.stderr || '' };
  }
}
function parseJson(res) {
  try { return JSON.parse(res.stdout); }
  catch { throw new Error(`输出不是 JSON：\n${res.stdout.slice(0, 500)}\n${res.stderr.slice(0, 500)}`); }
}

const mock = await startMock();
console.log(`\nMock OA: ${mock.url}\n配置目录: ${HOME}\n`);

await step('config init 原生模式不需要 corpid，只配 client_id/secret', async () => {
  const res = await cli([
    'config', 'init',
    '--base-url', mock.url,
    '--profile', 'native',
    '--oauth-protocol', 'native',
    '--app-key', 'native-client',
    '--app-secret', 'native-secret',
  ]);
  assert.equal(res.code, 0, res.stdout + res.stderr);
  const p = parseJson(await cli(['config', 'show', '--profile', 'native', '--json']));
  assert.equal(p.profile.oauthProtocol, 'native');
});

let nativeCalls;
await step('auth login 浏览器授权：URL 为原生端点 + client_id（无 corpid）', async () => {
  // 直接校验 buildAuthorizeUrl 产物
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  const store = require(path.join(ROOT, 'src', 'config.js'));
  const { E10Login } = require(path.join(ROOT, 'src', 'client', 'e10login.js'));
  process.env.E10_MCP_HOME = HOME;
  const profile = store.getProfile('native');
  const url = new E10Login(profile).buildAuthorizeUrl({
    redirectUri: 'http://127.0.0.1:17680/oauth/callback', state: 's1',
  });
  assert.ok(url.includes('/papi/sso/oauth2.0/authorize'), url);
  assert.ok(url.includes('client_id=native-client'), url);
  assert.ok(url.includes('response_type=code'), url);
  assert.ok(!url.includes('corpid='), url);
});

await step('网关 /api/login/prepare 给出原生授权地址（缺少 corpid 也通过）', async () => {
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  const { createHandler } = require(path.join(ROOT, 'src', 'authserver', 'server.js'));
  process.env.E10_MCP_HOME = HOME;
  const handler = createHandler({});
  // 用最小 http server 承载 handler
  const http = await import('node:http');
  const srv = http.createServer((req, res) => handler(req, res));
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/login/prepare`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile: 'native', baseUrl: mock.url }),
    });
    const data = await res.json();
    assert.equal(data.ok, true, JSON.stringify(data));
    assert.equal(data.mode, 'browser', JSON.stringify(data));
    assert.ok(data.authorizeUrl.includes('/papi/sso/oauth2.0/authorize'), data.authorizeUrl);
    assert.ok(data.authorizeUrl.includes('client_id=native-client'), data.authorizeUrl);
  } finally {
    await new Promise((r) => srv.close(r));
  }
});

await step('原生换票 + profile：浏览器授权回调走完整链路', async () => {
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  const { E10Auth } = require(path.join(ROOT, 'src', 'client', 'e10auth.js'));
  const { E10Login } = require(path.join(ROOT, 'src', 'client', 'e10login.js'));
  process.env.E10_MCP_HOME = HOME;
  const store = require(path.join(ROOT, 'src', 'config.js'));
  const profile = store.getProfile('native');
  const auth = new E10Auth(profile);
  const login = new E10Login(profile);
  // 1) 走授权页拿 code（模拟浏览器访问授权页 HTML 中携带的 code）
  const authUrl = login.buildAuthorizeUrl({ redirectUri: 'http://127.0.0.1:17680/oauth/callback', state: 's2' });
  const pageRes = await fetch(authUrl);
  const html = await pageRes.text();
  const m = html.match(/code=([^&"]+)/);
  assert.ok(m, '授权页应带 code');
  const code = decodeURIComponent(m[1]);
  // 2) 原生换票
  const token = await auth.exchangeToken(code, { redirectUri: 'http://127.0.0.1:17680/oauth/callback' });
  assert.ok(token.accessToken?.startsWith('ntat-'), JSON.stringify(token));
  // 3) 原生 profile 解析身份
  const identities = await login.whoami(token.accessToken, {});
  assert.ok(Array.isArray(identities) && identities.length > 0, JSON.stringify(identities));
  assert.equal(identities[0].userId, '1001', JSON.stringify(identities));
  assert.equal(identities[0].name, '张三', JSON.stringify(identities));
  assert.equal(identities[0].jobNum, 'A001', JSON.stringify(identities));
});

await step('请求确实打到原生端点（断言 mock 收到的路径）', async () => {
  const paths = mock.calls.map((c) => c.path);
  assert.ok(paths.includes('/papi/sso/oauth2.0/authorize'), paths.join(', '));
  assert.ok(paths.includes('/papi/sso/oauth2.0/accessToken'), paths.join(', '));
  assert.ok(paths.includes('/papi/sso/oauth2.0/profile'), paths.join(', '));
  assert.ok(!paths.includes('/oauth2/access_token'), '不应再打开放平台端点');
  nativeCalls = paths;
});

await mock.close();
console.log(`\n通过 ${pass} 项，失败 ${fail} 项`);
console.log(`原生端点调用：${[...new Set(nativeCalls || [])].join('、')}`);
process.exit(fail ? 1 : 0);
