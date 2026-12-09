/**
 * 端到端联调：CLI + 授权网关 + MCP，全部打到本地 Mock OA。
 * 运行：node test/smoke.mjs
 */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { startMock } from './mock-oa.mjs';

const execFileAsync = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, 'bin', 'e10.js');
const MCP_BIN = path.join(ROOT, 'bin', 'e10-mcp.js');

const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'e10-mcp-test-'));
const env = { ...process.env, E10_MCP_HOME: HOME, E10_JSON_ERRORS: '1', NO_COLOR: '1' };

let pass = 0;
let fail = 0;
const results = [];

async function step(name, fn) {
  try {
    await fn();
    pass += 1;
    results.push(`  ✓ ${name}`);
  } catch (e) {
    fail += 1;
    results.push(`  ✗ ${name}\n      ${e.message.split('\n').slice(0, 4).join('\n      ')}`);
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
  try {
    return JSON.parse(res.stdout);
  } catch {
    throw new Error(`输出不是 JSON：\n${res.stdout.slice(0, 500)}\n${res.stderr.slice(0, 500)}`);
  }
}

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

const mock = await startMock({ e9PublicKey: publicKey, e9PrivateKey: privateKey });

console.log(`\nMock OA: ${mock.url}\n配置目录: ${HOME}\n`);

/* ------------------------------ 基础命令 ------------------------------ */
await step('version 输出接口目录版本', async () => {
  const res = await cli(['--version']);
  assert.equal(res.code, 0);
  assert.match(res.stdout, /406 个接口/);
});

await step('config init 写入 profile', async () => {
  const res = await cli([
    'config', 'init',
    '--base-url', mock.url,
    '--app-key', 'app-key-1',
    '--app-secret', 'app-secret-1',
    '--corpid', 'corp-1',
    '--userid', '1001',
  ]);
  assert.equal(res.code, 0, res.stderr);
  const saved = JSON.parse(fs.readFileSync(path.join(HOME, 'config.json'), 'utf8'));
  assert.equal(saved.profiles.default.baseUrl, mock.url);
  assert.equal(saved.profiles.default.authMode, 'oauth2');
});

/* ------------------------------ 写操作两段式确认 ------------------------------ */
await step('写操作直接 api call 被拒绝（confirmation_required）', async () => {
  const res = await cli(['api', 'call', 'workflow.approve', '--param', 'requestId=123', '--json']);
  assert.notEqual(res.code, 0);
  assert.match(res.stderr, /confirmation_required/);
});

let confirmToken;
await step('api prepare 生成 preview 与 continuation（不发请求）', async () => {
  const res = await cli(['api', 'prepare', 'workflow.approve', '--param', 'requestId=123', '--json']);
  assert.equal(res.code, 0, res.stderr);
  const data = parseJson(res);
  assert.equal(data.ok, true);
  assert.equal(data.operation.id, 'workflow.approve');
  assert.equal(data.preview.write, true);
  assert.match(data.continuation, /^.+\..+$/);
  assert.equal(data.workflow.state, 'AWAITING_CONFIRMATION');
  const previewText = JSON.stringify(data.preview);
  assert.doesNotMatch(previewText, /accessToken|app_secret|appSecret/);
  confirmToken = data.continuation;
});

await step('api apply 无 --yes 被拒绝', async () => {
  const res = await cli(['api', 'apply', 'workflow.approve', '--param', 'requestId=123',
    '--continuation', confirmToken, '--json']);
  assert.notEqual(res.code, 0);
  assert.match(res.stderr, /confirmation_required/);
});

await step('api apply 入参被篡改时 continuation 校验失败', async () => {
  const res = await cli(['api', 'apply', 'workflow.approve', '--param', 'requestId=999',
    '--continuation', confirmToken, '--yes', '--json']);
  assert.notEqual(res.code, 0);
  assert.match(res.stderr, /continuation_mismatch/);
});

/* ------------------------------ E10 认证 ------------------------------ */
let firstToken;
await step('auth token 走 code → access_token 全流程', async () => {
  const res = await cli(['auth', 'token', '--json', '--reveal']);
  assert.equal(res.code, 0, res.stderr);
  const data = parseJson(res);
  assert.equal(data.ok, true);
  firstToken = fs.readFileSync(path.join(HOME, 'tokens', 'default.json'), 'utf8');
  assert.match(firstToken, /accessToken/);
});

await step('auth status --check 通过真实接口验证登录态', async () => {
  const res = await cli(['auth', 'status', '--check', '--json']);
  assert.equal(res.code, 0, res.stderr);
  const data = parseJson(res);
  assert.equal(data.loggedIn, true);
  assert.equal(data.check.ok, true);
});

/* ------------------------------ E10 业务调用 ------------------------------ */
await step('workflow todo 自动注入 access_token 与 userid', async () => {
  const res = await cli(['workflow', 'todo', '--json', '--size', '5']);
  assert.equal(res.code, 0, res.stderr);
  const data = parseJson(res);
  assert.equal(data.data.dataList.length, 2);
  assert.equal(data.data.dataList[0].requestId, '847719101440745472');
});

await step('api call 支持 --param 覆盖与嵌套路径参数缺失报错', async () => {
  const ok = await cli(['api', 'call', 'workflow.todoCount', '--param', 'mergeShow=true', '--json']);
  assert.equal(ok.code, 0, ok.stderr);
  assert.equal(parseJson(ok).data.count, 2);

  const bad = await cli(['api', 'call', 'doc.download', '--json']);
  assert.equal(bad.code, 2, '缺少路径参数应以 usage 退出码 2 结束');
  assert.match(bad.stderr, /path_param_missing/);
});

await step('令牌失效后自动重新授权并重试一次', async () => {
  mock.invalidateTokens();
  const res = await cli(['workflow', 'todo', '--json']);
  assert.equal(res.code, 0, res.stderr);
  assert.equal(parseJson(res).data.dataList.length, 2);
});

await step('接口调用失败返回结构化错误（error.type/subtype）', async () => {
  const res = await cli(['api', 'call', 'org.tree', '--param', 'pageSize=1', '--json', '--profile', 'nope']);
  assert.notEqual(res.code, 0);
  assert.match(res.stderr, /profile_missing/);
});

await step('api schema 输出中文参数表', async () => {
  const res = await cli(['api', 'schema', 'workflow.approve']);
  assert.equal(res.code, 0);
  assert.match(res.stdout, /requestId/);
  assert.match(res.stdout, /同意流程/);
});

await step('api list --search 支持中文关键词', async () => {
  const res = await cli(['api', 'list', '--search', '待办', '--limit', '60', '--json']);
  const data = parseJson(res);
  assert.ok(data.total > 0);
  assert.ok(data.items.some((i) => i.id === 'workflow.todo'));
});

/* ------------------------------ E9 ------------------------------ */
await step('E9 参数申请 token（RSA 签名）', async () => {
  const res = await cli([
    'config', 'init', '--profile', 'e9', '--system', 'e9',
    '--base-url', mock.url,
    '--appid', 'e9-app-1',
    '--spk', publicKey,
    '--userid', '1001',
  ]);
  assert.equal(res.code, 0, res.stderr);
  const login = await cli(['auth', 'token', '--profile', 'e9', '--json', '--reveal']);
  assert.equal(login.code, 0, login.stderr);
});

await step('E9 业务调用携带 token/userid 头', async () => {
  mock.calls.length = 0;
  const res = await cli(['api', 'call', 'org.tree', '--profile', 'e9', '--param', 'pageSize=10', '--json']);
  assert.equal(res.code, 0, res.stderr);
  const call = mock.calls.find((c) => c.path === '/api/hrm/restful/queryOrg');
  assert.ok(call, '应调用 queryOrg');
  assert.ok(call.headers.token, '应携带 token 头');
  assert.equal(call.headers.userid, '1001');
});

/* ------------------------------ 记忆与渲染 ------------------------------ */
await step('memory extract 抽取别名与字段语义并持久化', async () => {
  const msgList = [
    { msgRole: 'user', msgValue: '业务别名「问题流程」=工作流「E10客户问题支持解决流程」，workflowId=1003655203465764898。字段workcode的含义是工号' },
    { msgRole: 'assistant', msgValue: '已确认' },
  ];
  const res = await cli(['memory', 'extract', '--msg-list', JSON.stringify(msgList), '--json']);
  assert.equal(res.code, 0, res.stderr);
  const data = parseJson(res);
  assert.equal(data.saved, true);
  assert.ok(data.facts.some((f) => f.kind === 'alias' && f.value.id === '1003655203465764898'));
  assert.ok(data.facts.some((f) => f.kind === 'field' && f.key === 'workcode'));

  const got = await cli(['memory', 'get', '--json']);
  const mem = parseJson(got);
  assert.equal(mem.aliases['问题流程'].name, 'E10客户问题支持解决流程');
  assert.equal(mem.fields.workcode.meaning, '工号');
});

await step('memory 数据文件不含凭据', async () => {
  const files = fs.readdirSync(path.join(HOME, 'memory')).filter((f) => f.endsWith('.json'));
  assert.ok(files.length > 0);
  const text = fs.readFileSync(path.join(HOME, 'memory', files[0]), 'utf8');
  assert.doesNotMatch(text, /accessToken|appSecret|ETEAMSID|Cookie/);
});

await step('列表接口返回 renderMarkdown 话术', async () => {
  const res = await cli(['workflow', 'todo', '--size', '2', '--json']);
  assert.equal(res.code, 0, res.stderr);
  const data = parseJson(res);
  assert.ok(data.renderMarkdown, '应带渲染文本');
  assert.match(data.renderMarkdown, /共 2 条/);
  assert.match(data.renderMarkdown, /\| 标题 \|/);
});

/* ------------------------------ 环境包 ------------------------------ */
const PACK_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'e10-pack-test-'));
const packEnv = { ...env, E10_MCP_HOME: PACK_HOME };
async function packCli(args) {
  try {
    const { stdout } = await execFileAsync(process.execPath, [BIN, ...args], { env: packEnv, cwd: ROOT, maxBuffer: 10 * 1024 * 1024 });
    return { code: 0, stdout };
  } catch (e) { return { code: e.code || 1, stdout: e.stdout || '', stderr: e.stderr || '' }; }
}

await step('envpack init 写入仓库坐标', async () => {
  const res = await packCli(['envpack', 'init', '--app-id', 'A1', '--obj-id', 'O1', '--form-id', 'F1',
    '--field-version', 'V1', '--field-data', 'D1', '--json']);
  assert.equal(res.code, 0, res.stderr);
  const data = JSON.parse(res.stdout);
  assert.equal(data.ok, true);
  assert.equal(data.repo.appId, 'A1');
});

await step('envpack build 生成含版本与校验和的包', async () => {
  const res = await packCli(['envpack', 'build', '--include', 'doc=README.md', '--json']);
  assert.equal(res.code, 0, res.stderr);
  const data = JSON.parse(res.stdout);
  assert.equal(data.ok, true);
  assert.match(data.version, /^\d{8}\.\d{6}$/);
  assert.match(data.sha256, /^[0-9a-f]{64}$/);
  const pack = JSON.parse(fs.readFileSync(data.file, 'utf8'));
  assert.ok(pack.files.doc.includes('E10_MCP'), '应内嵌指定文档内容');
});

await step('envpack build 拒绝含凭据的包', async () => {
  const secretFile = path.join(PACK_HOME, 'secret.txt');
  fs.writeFileSync(secretFile, '{"app_secret":"abcdefghijklmnop"}');
  const res = await packCli(['envpack', 'build', '--include', 's=' + secretFile, '--json']);
  assert.notEqual(res.code, 0);
  assert.match(res.stderr || res.stdout, /envpack_contains_secret/);
});

await step('envpack verify 未 sync 时拒绝', async () => {
  const res = await packCli(['envpack', 'verify', '--json']);
  assert.notEqual(res.code, 0);
  assert.match(res.stderr || res.stdout, /pack_stale|envpack_not_synced/);
});

await step('envpack build 自动纳入 distill.json 采集结果', async () => {
  const distill = path.join(PACK_HOME, 'packs', 'default', 'distill.json');
  fs.mkdirSync(path.dirname(distill), { recursive: true });
  fs.writeFileSync(distill, JSON.stringify({
    schema: 'e10-distill/1', workflows: [{ name: '请假申请', id: '1001' }],
    menus: ['待办流程', '提交申请'], version: '10.0.2501.01',
  }));
  const res = await packCli(['envpack', 'build', '--json']);
  assert.equal(res.code, 0, res.stderr);
  const data = JSON.parse(res.stdout);
  const pack = JSON.parse(fs.readFileSync(data.file, 'utf8'));
  assert.equal(pack.workflows.length, 1);
  assert.equal(pack.menus.length, 2);
  assert.equal(pack.workflowsSource, 'distill.json');
  assert.equal(pack.oaVersion, '10.0.2501.01');
  fs.unlinkSync(distill);
});

await step('portal create-workflow 默认只预览，不真实创建', async () => {
  const res = await packCli(['portal', 'create-workflow', '--workflow-id', 'WF1', '--userid', 'U1', '--json']);
  assert.equal(res.code, 0, res.stderr);
  const data = JSON.parse(res.stdout);
  assert.equal(data.preview, true);
  assert.equal(data.request.method, 'POST');
  assert.equal(data.request.body.workflowId, 'WF1');
});

await step('portal create-workflow 预览明确提示后续步骤（不建空壳）', async () => {
  const res = await packCli(['portal', 'create-workflow', '--workflow-id', 'WF1', '--userid', 'U1', '--json']);
  assert.equal(res.code, 0, res.stderr);
  const data = JSON.parse(res.stdout);
  assert.equal(data.status, 'PREVIEW_ONLY');
  assert.ok(Array.isArray(data.nextSteps) && data.nextSteps.length >= 2);
  assert.match(data.warning, /空壳草稿/);
});

await step('portal apply-workflow 默认只预览，不真实发起', async () => {
  const res = await packCli(['portal', 'apply-workflow', '--workflow-id', 'WF1', '--userid', 'U1', '--form-data', '{"f1":"v1"}', '--json']);
  assert.equal(res.code, 0, res.stderr);
  const data = JSON.parse(res.stdout);
  assert.equal(data.preview, true);
  assert.equal(data.status, 'PREVIEW_ONLY');
  assert.ok(data.fields.includes('f1'));
  assert.match(data.warning, /不可撤销/);
});

await step('portal call 缺少会话时给出明确错误', async () => {
  const freshHome = fs.mkdtempSync(path.join(os.tmpdir(), 'e10-portal-'));
  const freshEnv = { ...env, E10_MCP_HOME: freshHome };
  await execFileAsync(process.execPath, [BIN, 'config', 'init', '--base-url', mock.url, '--json'], { env: freshEnv, cwd: ROOT }).catch(() => {});
  const r = await execFileAsync(process.execPath, [BIN, 'portal', 'call', '/api/workflow/todo', '--json'], {
    env: freshEnv, cwd: ROOT,
  }).catch((e) => e);
  const text = String(r.stdout || '') + String(r.stderr || '');
  assert.match(text, /portal_session_missing/);
});

await step('envpack set-session 保存门户会话且不回显明文', async () => {
  const res = await packCli(['envpack', 'set-session', '--eteamsid', 'PCACCOUNT_test-token-123456', '--json']);
  assert.equal(res.code, 0, res.stderr);
  const data = JSON.parse(res.stdout);
  assert.equal(data.ok, true);
  assert.ok(data.eteamsid.includes('...'), '应隐藏明文');
  const sf = JSON.parse(fs.readFileSync(data.savedTo, 'utf8'));
  assert.equal(sf.eteamsid, 'PCACCOUNT_test-token-123456');
});

await step('版本闸门：配置仓库但未 sync 时禁止 api call', async () => {
  const res = await packCli(['api', 'call', 'workflow.todo', '--json']);
  assert.notEqual(res.code, 0);
  assert.match(res.stderr || res.stdout, /pack_stale/);
});

await step('版本闸门：未 sync 时禁止业务快捷命令', async () => {
  const res = await packCli(['workflow', 'todo', '--json']);
  assert.notEqual(res.code, 0);
  assert.match(res.stderr || res.stdout, /pack_stale/);
});

await step('版本闸门：--skip-pack-gate 可放行（调试）', async () => {
  const script = path.join(ROOT, 'src', 'commands', 'envpack.js');
  const code = `const e=require(${JSON.stringify(script)}); if(!e.assertReady('default',{'skip-pack-gate':true})) process.exit(0); process.exit(1);`;
  const { stdout } = await execFileAsync(process.execPath, ['-e', code], { env: packEnv, cwd: ROOT });
  assert.equal(stdout, '');
});

await step('版本闸门：未配置仓库的用户不受影响', async () => {
  const freshHome = fs.mkdtempSync(path.join(os.tmpdir(), 'e10-nogate-'));
  const freshEnv = { ...env, E10_MCP_HOME: freshHome };
  const { stdout } = await execFileAsync(process.execPath, [BIN, 'envpack', 'info', '--json'], { env: freshEnv, cwd: ROOT });
  const data = JSON.parse(stdout);
  assert.equal(data.repo, null);
});

/* ------------------------------ 授权网关 ------------------------------ */
const gatewayPort = 17690 + Math.floor(Math.random() * 40);
let gatewayProc;
await step('auth serve 启动网关并通过健康检查', async () => {
  gatewayProc = execFile(process.execPath, [BIN, 'auth', 'serve', '--port', String(gatewayPort)], { env, cwd: ROOT });
  gatewayProc.stderr.on('data', () => {});
  let health = null;
  for (let i = 0; i < 40; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${gatewayPort}/healthz`);
      health = await res.json();
      if (health.ok) break;
    } catch {
      await new Promise((r) => setTimeout(r, 150));
    }
  }
  assert.equal(health?.ok, true, '网关未就绪');
});

await step('授权页可访问且包含 E9/E10 表单', async () => {
  const res = await fetch(`http://127.0.0.1:${gatewayPort}/authorize`);
  const html = await res.text();
  assert.equal(res.status, 200);
  assert.match(html, /E10 开放平台/);
  assert.match(html, /E9 开放平台/);
  assert.match(html, /授权并保存/);
});

await step('网关授权接口 → 一次性 code → /oauth/token 换取令牌', async () => {
  const redirectUri = 'http://127.0.0.1:17999/callback';
  const authRes = await fetch(`http://127.0.0.1:${gatewayPort}/api/auth/authorize`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system: 'e10',
      profileName: 'gw-demo',
      baseUrl: mock.url,
      corpid: 'corp-1',
      appKey: 'app-key-1',
      appSecret: 'app-secret-1',
      userId: '1001',
      redirect_uri: redirectUri,
      state: 'xyz',
    }),
  });
  const authData = await authRes.json();
  assert.equal(authData.ok, true, JSON.stringify(authData));
  assert.ok(authData.redirect.startsWith(redirectUri));
  const code = new URL(authData.redirect).searchParams.get('code');
  assert.ok(code);

  const tokenRes = await fetch(`http://127.0.0.1:${gatewayPort}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ grant_type: 'authorization_code', code, redirect_uri: redirectUri, client_id: 'e10-cli' }),
  });
  const tokenData = await tokenRes.json();
  assert.equal(tokenData.ok, true, JSON.stringify(tokenData));
  assert.equal(tokenData.profile.baseUrl, mock.url);
  assert.ok(tokenData.profile.appSecret, '回环地址应返回完整凭据供 CLI 落库');

  const again = await fetch(`http://127.0.0.1:${gatewayPort}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ grant_type: 'authorization_code', code, redirect_uri: redirectUri }),
  });
  const againData = await again.json();
  assert.equal(againData.ok, false, 'code 必须一次性');
});

await step('网关拒绝非法参数（缺 corpid）', async () => {
  const res = await fetch(`http://127.0.0.1:${gatewayPort}/api/auth/authorize`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ system: 'e10', baseUrl: mock.url, appKey: 'k', appSecret: 's' }),
  });
  const data = await res.json();
  assert.equal(res.status, 400);
  assert.equal(data.error.subtype, 'corpid_required');
});

/* ------------------------ 应用授权登录（新流程） ------------------------ */

const GW = `http://127.0.0.1:${gatewayPort}`;

await step('登录页可访问（应用授权入口，不再是配置表单）', async () => {
  const res = await fetch(`${GW}/login?profile=default`);
  const html = await res.text();
  assert.equal(res.status, 200);
  assert.match(html, /泛微 OA 应用授权/);
  assert.match(html, /BOOTSTRAP|baseUrl/);
});

await step('应用授权页：识别系统 → 直达 OA 授权页 → 回调落库会话', async () => {
  const init = await cli([
    'config', 'init', '--profile', 'appauth',
    '--base-url', mock.url, '--app-key', 'app-key-1', '--app-secret', 'app-secret-1', '--corpid', 'corp-1',
  ]);
  assert.equal(init.code, 0, init.stderr);

  const prep = await fetch(`${GW}/api/login/prepare`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ profile: 'appauth', baseUrl: mock.url, force: true }),
  });
  const data = await prep.json();
  assert.equal(data.mode, 'browser', JSON.stringify(data));
  assert.ok(data.authorizeUrl.includes('/oauth2/authorize'), '应直接给出 OA 授权页地址');

  // 模拟浏览器打开 OA 授权页并点「同意并授权」
  const pageRes = await fetch(data.authorizeUrl);
  const pageHtml = await pageRes.text();
  assert.match(pageHtml, /同意并授权/);
  const consent = pageHtml.match(/id="consent" href="([^"]+)"/)[1].replace(/&amp;/g, '&');

  const cb = await fetch(consent);
  const cbHtml = await cb.text();
  assert.equal(cb.status, 200);
  assert.match(cbHtml, /"view":"done"/);
  assert.match(cbHtml, /"userId":"1001"/);

  const sess = await (await fetch(`${GW}/api/login/session?profile=appauth`)).json();
  assert.equal(sess.session.loggedIn, true);
  assert.equal(sess.session.method, 'oauth2-browser');
  assert.equal(sess.identities.length, 1);
  assert.equal(sess.identities[0].userId, '1001');

  const st = await cli(['auth', 'identity', 'list', '--profile', 'appauth', '--json']);
  assert.equal(st.code, 0, st.stderr);
  assert.equal(parseJson(st).activeUserId, '1001');
});

await step('账号密码登录 → 双身份 → 调用前提示选择', async () => {
  const res = await cli([
    'auth', 'login', '--profile', 'multiuser',
    '--base-url', mock.url, '--app-key', 'app-key-1', '--app-secret', 'app-secret-1', '--corpid', 'corp-1',
    '--account', 'multi', '--password', 'Passw0rd!', '--json',
  ]);
  assert.equal(res.code, 0, res.stderr);
  const data = parseJson(res);
  assert.equal(data.identities.length, 2, JSON.stringify(data.identities));

  const blocked = await cli(['workflow', 'todo', '--profile', 'multiuser', '--json']);
  assert.equal(blocked.code, 4, `未选择身份应返回认证错误:\n${blocked.stdout}${blocked.stderr}`);
  assert.match(blocked.stderr + blocked.stdout, /ambiguous_identity|多个身份/);

  const use = await cli(['auth', 'identity', 'use', '1', '--profile', 'multiuser', '--json']);
  assert.equal(use.code, 0, use.stderr);
  assert.equal(parseJson(use).identity.userId, '205');

  mock.calls.length = 0;
  const ok = await cli(['workflow', 'todo', '--profile', 'multiuser', '--json']);
  assert.equal(ok.code, 0, ok.stderr);
  const call = mock.calls.filter((c) => c.path.includes('getToDoWorkflowRequestList')).pop();
  assert.equal(call.body.userid, '205', '应把选定身份作为 userid 注入');
});

await step('--as 单次指定身份，不改变会话默认身份', async () => {
  mock.calls.length = 0;
  const res = await cli(['workflow', 'todo', '--profile', 'multiuser', '--as', '101', '--json']);
  assert.equal(res.code, 0, res.stderr);
  const call = mock.calls.filter((c) => c.path.includes('getToDoWorkflowRequestList')).pop();
  assert.equal(call.body.userid, '101');

  const list = await cli(['auth', 'identity', 'list', '--profile', 'multiuser', '--json']);
  assert.equal(parseJson(list).activeUserId, '205', '--as 不应改变默认身份');
});

await step('E9 账号登录：校验登录 → 会话落库 → 调用带 token/userid', async () => {
  const res = await cli([
    'auth', 'login', '--profile', 'e9login', '--system', 'e9',
    '--base-url', mock.url, '--appid', 'e9-app-1', '--spk', publicKey,
    '--account', 'e9user', '--password', 'Passw0rd!', '--json',
  ]);
  assert.equal(res.code, 0, res.stderr);
  const data = parseJson(res);
  assert.equal(data.identities[0].userId, '9001');
  assert.equal(data.method, 'e9-login');

  mock.calls.length = 0;
  const ok = await cli(['workflow', 'todo', '--profile', 'e9login', '--json']);
  assert.equal(ok.code, 0, ok.stderr);
  const call = mock.calls.filter((c) => c.path.includes('getToDoWorkflowRequestList')).pop();
  assert.equal(call.headers.userid, '9001');
  assert.ok(call.headers.token, 'E9 应携带 token 头');
});

await step('auth login 浏览器模式：CLI 轮询网关会话并输出身份', async () => {
  const gwPort = 17730;
  const init = await cli([
    'config', 'init', '--profile', 'poll',
    '--base-url', mock.url, '--app-key', 'app-key-1', '--app-secret', 'app-secret-1', '--corpid', 'corp-1',
  ]);
  assert.equal(init.code, 0, init.stderr);

  const child = execFile(
    process.execPath,
    [BIN, 'auth', 'login', '--no-open', '--profile', 'poll', '--gateway', `http://127.0.0.1:${gwPort}`, '--timeout', '60'],
    { env, cwd: ROOT },
  );
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (d) => { stdout += d.toString(); });
  child.stderr.on('data', (d) => { stderr += d.toString(); });

  let ready = false;
  for (let i = 0; i < 80; i += 1) {
    try {
      const r = await fetch(`http://127.0.0.1:${gwPort}/healthz`);
      if ((await r.json()).ok) { ready = true; break; }
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 120));
  }
  assert.ok(ready, `授权网关未就绪: ${stderr}`);

  // 模拟用户在授权页完成账号登录
  const acc = await fetch(`http://127.0.0.1:${gwPort}/api/login/account`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ profile: 'poll', baseUrl: mock.url, account: 'zhangsan', password: 'Passw0rd!' }),
  });
  const accData = await acc.json();
  assert.equal(accData.ok, true, JSON.stringify(accData));

  const exit = await new Promise((resolve) => child.on('exit', (code) => resolve(code)));
  assert.equal(exit, 0, `auth login 退出码 ${exit}\n${stdout}\n${stderr}`);
  assert.match(stdout, /会话已保存/);
  assert.match(stdout, /1001/);

  const token = JSON.parse(fs.readFileSync(path.join(HOME, 'tokens', 'poll.json'), 'utf8'));
  assert.ok(token.accessToken, '应写入令牌');
  assert.equal(token.identities.length, 1);
});

/* ------------------ 只给域名：连接器协议（对齐 cli.json） ------------------ */

function connectorHome() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'e10-domain-'));
}

/** 模拟宿主：启动 CLI（连接器模式），从 stdout 抓 127.0.0.1 授权地址 */
function startConnector(home, args) {
  const child = execFile(process.execPath, [BIN, ...args], {
    env: { ...env, E10_MCP_HOME: home, E10_APP_KEY: 'app-key-1', E10_APP_SECRET: 'app-secret-1', E10_CORPID: 'corp-1' },
    cwd: ROOT,
  });
  const io = { child, stdout: '', stderr: '' };
  child.stdout.on('data', (d) => { io.stdout += d.toString(); });
  child.stderr.on('data', (d) => { io.stderr += d.toString(); });
  io.exit = new Promise((r) => child.on('exit', (code) => r(code)));
  io.url = async () => {
    for (let i = 0; i < 120; i += 1) {
      const m = io.stdout.match(/https?:\/\/127\.0\.0\.1:\d+\/login\?\S*/);
      if (m) return m[0];
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error(`未输出授权地址：\n${io.stdout}\n${io.stderr}`);
  };
  return io;
}

/** 走完 OA 授权页：prepare → 授权页 → 同意 → 回调 */
async function finishAuthorize(loginUrl, body) {
  const origin = `http://${new URL(loginUrl).host}`;
  const prep = await (await fetch(`${origin}/api/login/prepare`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })).json();
  assert.equal(prep.mode, 'browser', JSON.stringify(prep));
  const authPage = await (await fetch(prep.authorizeUrl)).text();
  const consent = authPage.match(/id="consent" href="([^"]+)"/)[1].replace(/&amp;/g, '&');
  await (await fetch(consent)).text();
  return prep;
}

await step('只给域名（--base-url）+ 连接器模式：输出回环授权地址并等待宿主完成', async () => {
  const home = connectorHome();
  const port = 17740;
  const io = startConnector(home, [
    '--base-url', mock.url, '--is-connector', 'true', 'auth', 'login',
    '--gateway', `http://127.0.0.1:${port}`, '--timeout', '60',
  ]);
  const loginUrl = await io.url();
  assert.ok(
    loginUrl.startsWith('http://127.0.0.1:') && loginUrl.includes('/login?'),
    '授权地址必须是回环地址（authUrlDomain=127.0.0.1）',
  );

  const html = await (await fetch(loginUrl)).text();
  const boot = JSON.parse(html.match(/var BOOT = (\{.*?\});/s)[1]);
  assert.equal(boot.view, 'browser', '已知域名应直接进入授权视图');
  assert.equal(boot.baseUrl, mock.url);

  await finishAuthorize(loginUrl, { profile: boot.profile, baseUrl: boot.baseUrl });
  const exit = await io.exit;
  assert.equal(exit, 0, `退出码 ${exit}\n${io.stdout}\n${io.stderr}`);
  assert.doesNotMatch(io.stdout, /配置已保存/, '连接器模式 stdout 不应有噪声行');
  assert.match(io.stdout, /会话已保存/);

  const token = JSON.parse(fs.readFileSync(path.join(home, 'tokens', `${boot.profile}.json`), 'utf8'));
  assert.equal(token.session.method, 'oauth2-browser');
  assert.equal(token.identities[0].userId, '1001');
  fs.rmSync(home, { recursive: true, force: true });
});

await step('连接器首次连接（命令零参数）：页面只问域名 → 跳 OA 授权页 → 落库', async () => {
  const home = connectorHome();
  const port = 17741;
  const io = startConnector(home, ['--is-connector', 'true', 'auth', 'login', '--gateway', `http://127.0.0.1:${port}`, '--timeout', '60']);
  const loginUrl = await io.url();
  const html = await (await fetch(loginUrl)).text();
  const boot = JSON.parse(html.match(/var BOOT = (\{.*?\});/s)[1]);
  assert.equal(boot.view, 'setup', '没有域名时只应显示域名输入框');
  assert.match(html, /只需填域名/, '页面应说明只需填域名');

  await finishAuthorize(loginUrl, { profile: '', baseUrl: mock.url });
  const exit = await io.exit;
  assert.equal(exit, 0, `${io.stdout}\n${io.stderr}`);
  assert.equal(fs.readdirSync(path.join(home, 'tokens')).length, 1);
  fs.rmSync(home, { recursive: true, force: true });
});

await step('--base-url 无协议自动补 https，多域名按域名派生环境互不覆盖', async () => {
  const home = connectorHome();
  const run = (args) => new Promise((resolve) => {
    execFile(process.execPath, [BIN, ...args], { env: { ...env, E10_MCP_HOME: home }, cwd: ROOT }, (err, stdout, stderr) => {
      resolve({ code: err ? err.code : 0, stdout: stdout || '', stderr: stderr || '' });
    });
  });
  const first = await run(['--base-url', 'oa.example.com', 'config', 'show']);
  assert.equal(first.code, 0, first.stderr);
  const second = await run(['--base-url', 'oa2.example.com', 'config', 'show']);
  assert.equal(second.code, 0, second.stderr);

  const cfg = JSON.parse(fs.readFileSync(path.join(home, 'config.json'), 'utf8'));
  assert.equal(cfg.profiles.default.baseUrl, 'https://oa.example.com');
  assert.equal(cfg.profiles.oa2_example_com.baseUrl, 'https://oa2.example.com');
  fs.rmSync(home, { recursive: true, force: true });
});

await step('auth status --json 输出连接器约定的 loggedIn / valid 字段', async () => {
  const res = await cli(['--json', 'auth', 'status', '--profile', 'default']);
  assert.equal(res.code, 0, res.stderr);
  const data = parseJson(res);
  assert.equal(data.loggedIn, true);
  assert.equal(data.valid, true);
});

await step('api call --dry-run 不发送请求，且隐藏敏感参数', async () => {
  mock.calls.length = 0;
  const res = await cli(['api', 'call', 'workflow.todo', '--dry-run']);
  assert.equal(res.code, 0, res.stderr);
  assert.match(res.stdout, /请求预览/);
  assert.equal(mock.calls.length, 0);
  assert.ok(!res.stdout.includes('app-secret-1'));
});

/* ------------------------------ MCP ------------------------------ */
await step('MCP server 完成 initialize / tools/list / tools/call', async () => {
  const child = execFile(process.execPath, [MCP_BIN], { env, cwd: ROOT });
  let buffer = '';
  const responses = [];
  child.stdout.on('data', (chunk) => {
    buffer += chunk.toString();
    let idx;
    while ((idx = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (line) responses.push(JSON.parse(line));
    }
  });

  const sendMsg = (msg) => child.stdin.write(`${JSON.stringify(msg)}\n`);
  sendMsg({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05' } });
  sendMsg({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  sendMsg({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'e10_api_search', arguments: { keyword: '待办', limit: 3 } } });
  sendMsg({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'e10_envpack_status', arguments: {} } });

  const waitFor = async (id) => {
    for (let i = 0; i < 60; i += 1) {
      const hit = responses.find((r) => r.id === id);
      if (hit) return hit;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error(`MCP 未返回 id=${id}`);
  };

  const init = await waitFor(1);
  assert.equal(init.result.serverInfo.name, 'e10-mcp');
  const tools = await waitFor(2);
  assert.ok(tools.result.tools.length >= 9);
  const toolNames = tools.result.tools.map((t) => t.name);
  for (const n of ['e10_envpack_status', 'e10_envpack_distill', 'e10_envpack_publish', 'e10_envpack_sync', 'e10_portal_create_workflow', 'e10_portal_submit_workflow', 'e10_portal_apply_workflow']) {
    assert.ok(toolNames.includes(n), `MCP 应暴露 ${n}`);
  }
  const call = await waitFor(3);
  const payload = JSON.parse(call.result.content[0].text);
  assert.ok(payload.total > 0);
  const packStatus = await waitFor(4);
  const packPayload = JSON.parse(packStatus.result.content[0].text);
  assert.equal(packPayload.ok, true);
  assert.ok('repoConfigured' in packPayload && 'ready' in packPayload);
  child.kill();
});

/* ------------------------------ 收尾 ------------------------------ */
if (gatewayProc) gatewayProc.kill();
await mock.close();

console.log(results.join('\n'));
console.log(`\n通过 ${pass} 项，失败 ${fail} 项\n`);
if (fail > 0) process.exit(1);
