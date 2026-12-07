'use strict';

/**
 * e10 auth —— 应用授权登录、身份管理与令牌管理
 *
 * 四种入口：
 *   1) 浏览器应用授权（默认，推荐）：e10 auth login
 *      —— 打开本机网关的「应用授权页」，自动识别 E9/E10 并直达 OA 自己的登录授权页，
 *         授权成功后会话（令牌 + 身份）自动保存，后续调用自动携带。
 *   2) 账号密码登录（无浏览器）：e10 auth login --account zhangsan --password ***
 *      —— E10 走 checkAccount + get_logintoken；E9 走登录校验接口。
 *   3) 参数直连（CI / 服务端）：e10 auth login --direct --base-url ... --app-key ...
 *   4) 手工令牌：e10 auth set-token --token ...
 */

const { E10Error } = require('../errors');
const store = require('../config');
const catalog = require('../catalog');
const { out, json } = require('../output');
const { flagStr, flagBool, flagInt } = require('../args');
const { openBrowser } = require('../open');
const gateway = require('../client/gateway');
const { OpenApiClient } = require('../client');
const { E10Auth } = require('../client/e10auth');
const { E9Auth } = require('../client/e9auth');
const { E10Login } = require('../client/e10login');
const { E9Login } = require('../client/e9login');
const { persistSession, sessionPayload, useIdentity } = require('../client/session');
const { readIdentities, activeIdentity, matchIdentity, describe } = require('../client/identity');
const { isConnectorMode, normalizeBaseUrl, hostOf } = require('../globalflags');

function profilePatchFromFlags(flags) {
  const patch = {};
  const map = {
    'base-url': 'baseUrl',
    system: 'system',
    'app-key': 'appKey',
    'app-secret': 'appSecret',
    corpid: 'corpid',
    userid: 'userId',
    'auth-mode': 'authMode',
    'access-token': 'accessToken',
    'access-name': 'accessName',
    'access-pwd': 'accessPwd',
    'secret-key': 'secretKey',
  };
  for (const [flag, key] of Object.entries(map)) {
    const v = flagStr(flags, flag);
    if (v) patch[key] = v;
  }
  if (patch.baseUrl) patch.baseUrl = patch.baseUrl.replace(/\/+$/, '');
  const appid = flagStr(flags, 'appid');
  const spk = flagStr(flags, 'spk');
  const e9User = flagStr(flags, 'e9-userid');
  if (appid || spk || e9User) {
    patch.e9 = {};
    if (appid) patch.e9.appid = appid;
    if (spk) patch.e9.spk = readKey(spk);
    if (e9User) patch.e9.userId = e9User;
  }
  return patch;
}

function readKey(value) {
  if (typeof value === 'string' && value.startsWith('@')) {
    const fs = require('node:fs');
    const file = value.slice(1);
    if (!fs.existsSync(file)) throw new E10Error('usage', 'file_not_found', `密钥文件不存在：${file}`);
    return fs.readFileSync(file, 'utf8').trim();
  }
  return value;
}

/* --------------------------- 应用授权登录 --------------------------- */

function ensureProfileFromFlags(name, patch) {
  const existing = store.hasProfile(name) ? store.getProfile(name) : null;
  const system = String(patch.system || existing?.system || 'e10').toLowerCase();
  const merged = { ...(existing || {}), ...patch, system, name };
  if (system === 'e9') merged.authMode = 'appid';
  if (!merged.authMode) merged.authMode = 'oauth2';
  if (patch.e9) merged.e9 = { ...(existing?.e9 || {}), ...patch.e9 };
  store.upsertProfile(name, merged, { makeCurrent: true });
  return store.getProfile(name);
}

/** 无浏览器：用 OA 账号密码直接完成登录并落库会话 */
async function loginWithAccount(profile, { account, password }) {
  if ((profile.system || 'e10') === 'e9') {
    const result = await new E9Login(profile).identitiesFromAccount({ account, password });
    const token = await new E9Auth(profile).applyToken();
    return persistSession(profile.name, {
      accessToken: token.accessToken,
      refreshToken: token.secretToken,
      expiresIn: Math.max(1, Math.round((token.expiresAt - Date.now()) / 1000)),
      method: 'e9-login',
      account,
      cookie: result.cookie,
      identities: result.identities,
    });
  }
  const result = await new E10Login(profile).identitiesFromAccount({ account, password });
  const token = await new E10Auth(profile).ensureToken();
  return persistSession(profile.name, {
    accessToken: token.accessToken,
    refreshToken: token.refreshToken,
    expiresIn: Math.max(1, Math.round((token.expiresAt - Date.now()) / 1000)),
    method: 'account',
    account,
    identities: result.identities,
  });
}

function methodLabel(m) {
  return (
    {
      'oauth2-browser': 'OA 应用授权页',
      account: 'OA 账号登录（E10）',
      'e9-login': 'E9 登录校验',
      'e9-appid': 'E9 应用凭据',
    }[m] || m
  );
}

function printSession(saved, name) {
  const list = readIdentities(saved);
  const active = activeIdentity(saved);
  out(`✓ 登录成功，会话已保存到 profile「${name}」`);
  if (saved.session?.method) out(`  登录方式：${methodLabel(saved.session.method)}`);
  if (saved.session?.account) out(`  登录账号：${saved.session.account}`);
  if (saved.expiresAt) out(`  有效期至：${new Date(saved.expiresAt).toLocaleString('zh-CN')}`);
  if (!list.length) {
    out('  身份：未识别到人员信息（调用需要 userid 的接口时请用 --as 指定）');
    return;
  }
  out(`  身份候选（${list.length}）：`);
  list.forEach((x, i) => {
    out(`  ${active && x.userId === active.userId ? '*' : ' '} ${i + 1}. ${describe(x)}`);
  });
  if (!active && list.length > 1) {
    out('');
    out('⚠ 该账号关联多个身份，调用前请先选择：');
    out('    e10 auth identity use <序号|账号|userid>');
    out('    （单次调用也可加 --as <账号|userid>）');
  } else if (active) {
    out(`  当前身份：${describe(active)}`);
  }
}

async function startGateway(gatewayUrl, { quiet = false } = {}) {
  let health = await gateway.health(gatewayUrl);
  if (health) return { url: gatewayUrl, owned: null };
  const port = Number(new URL(gatewayUrl).port || 17680);
  const { startServer } = require('../authserver/server');
  const owned = await startServer({ port, host: '127.0.0.1', quiet: true });
  health = await gateway.health(owned.url);
  if (!health) {
    await owned.close();
    throw new E10Error('config', 'gateway_start_failed', `授权网关启动失败：${gatewayUrl}`);
  }
  if (!quiet) out(`授权网关已在 ${owned.url} 启动`);
  return { url: owned.url, owned };
}

/**
 * 轮询网关会话，等待浏览器里完成登录。
 * requireIdentity=true 时（连接器模式）会等用户在页面上选完身份再返回，避免页面被提前关掉。
 */
async function waitForSession(gatewayUrl, name, { timeoutSec, since, requireIdentity = false }) {
  const deadline = Date.now() + timeoutSec * 1000;
  let last = null;
  const fresh = (s) => s.loggedIn && s.loginAt && s.loginAt !== since;
  while (Date.now() < deadline) {
    let payload = null;
    try {
      payload = await gateway.getJson(gatewayUrl, `/api/login/session?profile=${encodeURIComponent(name)}`);
    } catch {
      /* 网关刚启动时可能尚未就绪 */
    }
    let session = payload?.session || {};
    // 用户在页面上填了新域名时，网关会按域名派生环境名：跟随网关当前会话
    if (!fresh(session)) {
      try {
        const cur = await gateway.getJson(gatewayUrl, '/api/login/session');
        const cs = cur?.session || {};
        if (fresh(cs)) {
          payload = cur;
          session = cs;
        }
      } catch {
        /* 忽略 */
      }
    }
    if (fresh(session)) {
      last = payload;
      if (!requireIdentity || !session.ambiguous) return payload;
    }
    await new Promise((r) => setTimeout(r, 600));
  }
  return last;
}

async function login(positional, flags) {
  const name = process.env.E10_PROFILE || flagStr(flags, 'profile') || store.resolveProfileName();
  const patch = profilePatchFromFlags(flags);
  if (patch.baseUrl) {
    const normalized = normalizeBaseUrl(patch.baseUrl);
    if (!normalized) {
      throw new E10Error('usage', 'base_url_invalid', `无法识别的系统地址：${patch.baseUrl}`, {
        hint: '示例：e10 --base-url https://oa.example.com auth login',
      });
    }
    patch.baseUrl = normalized;
  }
  const account = flagStr(flags, 'account');
  const password = flagStr(flags, 'password');

  const asJson = flagBool(flags, 'json');
  if (patch.baseUrl || patch.system || patch.appKey || patch.appid) {
    const saved = ensureProfileFromFlags(name, patch);
    // 连接器模式下保持 stdout 干净（宿主只认授权地址那一行）
    if (!flagBool(flags, 'quiet') && !asJson && !isConnectorMode()) {
      out(`配置已保存：${String(saved.system || 'e10').toUpperCase()} · ${saved.baseUrl}`);
    }
  }

  // ---------- A. 账号密码登录（无浏览器） ----------
  if (account) {
    if (!password) throw new E10Error('usage', 'password_required', '请同时提供 --password');
    if (!store.hasProfile(name)) {
      throw new E10Error('config', 'profile_missing', `profile「${name}」不存在`, {
        hint: `首次使用请带上系统地址：e10 auth login --base-url https://oa.example.com --account ${account} --password ***`,
      });
    }
    const profile = store.getProfile(name);
    const saved = await loginWithAccount(profile, { account, password });
    if (flagBool(flags, 'json')) {
      return json({ ok: true, profile: name, ...sessionPayload(name).session, identities: readIdentities(saved) });
    }
    printSession(saved, name);
    return;
  }

  // ---------- B. 参数直连：直接换应用令牌（CI / 服务端） ----------
  if (flagBool(flags, 'direct')) {
    if (!store.hasProfile(name)) {
      throw new E10Error('config', 'profile_missing', `profile「${name}」不存在`, {
        hint: '先执行 e10 config init --base-url ... --app-key ... --app-secret ... --corpid ...',
      });
    }
    const profile = store.getProfile(name);
    const isE9 = (profile.system || 'e10') === 'e9';
    const auth = isE9 ? new E9Auth(profile) : new E10Auth(profile);
    const token = isE9 ? await auth.applyToken() : await auth.fullAuthorize();
    out(`✓ 授权成功（${String(profile.system || 'e10').toUpperCase()}）${profile.baseUrl}`);
    out(`  令牌：${store.mask(token.accessToken)}　有效期至 ${new Date(token.expiresAt).toLocaleString('zh-CN')}`);
    if (flagBool(flags, 'json')) json({ ok: true, profile: name, expiresAt: token.expiresAt });
    return;
  }

  // ---------- C. 浏览器：应用授权登录页 ----------
  const connector = isConnectorMode();
  const gatewayUrl = String(flagStr(flags, 'gateway', gateway.DEFAULT_GATEWAY)).replace(/\/+$/, '');
  const timeoutSec = flagInt(flags, 'timeout', connector ? 900 : 300);

  // 连接器重复连接：已有有效会话且身份明确时直接复用，不再弹授权页
  if (connector && !flagBool(flags, 'force')) {
    const existing = store.loadToken(name);
    if (existing && store.tokenValid(existing)) {
      const list = readIdentities(existing);
      const active = activeIdentity(existing);
      if (!(list.length > 1 && !active)) {
        process.stderr.write('已登录，复用现有会话（需要重新授权时加 --force）\n');
        if (asJson) return json({ ok: true, profile: name, ...sessionPayload(name).session });
        printSession(existing, name);
        return;
      }
    }
  }

  if (store.hasProfile(name)) {
    const p = store.getProfile(name);
    const native = String(p.oauthProtocol || 'open').toLowerCase() === 'native';
    const missing =
      (p.system || 'e10') === 'e9'
        ? [!p.e9?.appid && 'appid', !p.e9?.spk && 'spk'].filter(Boolean)
        : (native ? ['appKey', 'appSecret'] : ['appKey', 'appSecret', 'corpid']).filter((k) => !p[k]);
    if (missing.length) {
      process.stderr.write(
        `提示：环境「${name}」还缺应用凭据（${missing.join(' / ')}），可在授权页内一次性补填；` +
          `管理员也可执行 e10 config set --profile ${name} --app-key ... --app-secret ... --corpid ...\n`,
      );
    }
  }

  const { url: gwUrl, owned } = await startGateway(gatewayUrl, { quiet: connector });

  try {
    const since = sessionPayload(name).session.loginAt || '';
    const qs = new URLSearchParams({ profile: name });
    if (store.hasProfile(name)) qs.set('baseUrl', store.getProfile(name).baseUrl || '');
    qs.set('auto', '1');
    const loginUrl = `${gwUrl}/login?${qs.toString()}`;

    if (connector) {
      // 连接器：调用方（WorkBuddy 等）按 authUrlDomain 捕获这一行并打开内嵌页面。
      // 若部署方把 authUrlDomain 指向 OA 自己的域名（E10_AUTH_URL_DOMAIN），直接输出 OA 授权页地址，
      // 连本地中转页都不经过；否则输出本地授权页，由它 302 到 OA。
      let target = loginUrl;
      const authDomain = String(process.env.E10_AUTH_URL_DOMAIN || '').trim().toLowerCase();
      if (authDomain && store.hasProfile(name)) {
        try {
          const prep = await gateway.postJson(gwUrl, '/api/login/prepare', {
            profile: name,
            baseUrl: store.getProfile(name).baseUrl,
          });
          if (prep.mode === 'browser' && prep.authorizeUrl && hostOf(prep.authorizeUrl) === authDomain) {
            target = prep.authorizeUrl;
          }
        } catch {
          /* 拿不到直链就回退到本地授权页 */
        }
      }
      out(target);
      process.stderr.write('等待在浏览器中完成登录授权…\n');
    } else {
      out('请在浏览器中完成登录授权（登录与授权都在 OA 系统页面完成）：');
      out(`  ${loginUrl}`);
      if (!flagBool(flags, 'no-open')) {
        const opened = await openBrowser(loginUrl);
        if (!opened) out('（未能自动打开浏览器，请手动复制上面的地址）');
      }
      out(`等待登录结果（最长 ${timeoutSec} 秒）...`);
    }

    const payload = await waitForSession(gwUrl, name, { timeoutSec, since, requireIdentity: connector });
    if (!payload) {
      throw new E10Error('auth', 'authorization_timeout', `等待登录超时（${timeoutSec} 秒）`, {
        hint: '确认浏览器里已完成 OA 登录授权；也可在授权页改用「账号密码登录」',
      });
    }
    const actualName = payload.profile || name;
    if (flagBool(flags, 'json')) return json({ ok: true, profile: actualName, ...payload.session });
    printSession(store.loadToken(actualName) || {}, actualName);
  } finally {
    if (owned) await owned.close();
  }
}

/* --------------------------- 网关服务 --------------------------- */

async function serve(positional, flags) {
  const port = flagInt(flags, 'port', Number(process.env.E10_GATEWAY_PORT || 17680));
  const host = flagStr(flags, 'host', '127.0.0.1');
  const { startServer } = require('../authserver/server');
  const srv = await startServer({ port, host });
  out(`授权网关已启动：${srv.url}`);
  out(`  授权页：${srv.url}/authorize`);
  out(`  健康检查：${srv.url}/healthz`);
  out('  按 Ctrl+C 停止');
  if (flagBool(flags, 'open')) await openBrowser(`${srv.url}/authorize`);
  await new Promise(() => {});
}

/* --------------------------- 令牌管理 --------------------------- */

async function status(positional, flags) {
  const name = store.resolveProfileName(flagStr(flags, 'profile') || positional[0]);
  const profile = store.getProfile(name);
  const token = store.loadToken(name);
  const identities = readIdentities(token);
  const active = activeIdentity(token);
  const payload = {
    ok: true,
    profile: name,
    system: profile.system || 'e10',
    baseUrl: profile.baseUrl,
    authMode: profile.authMode || 'oauth2',
    userId: active?.userId || profile.userId || profile.e9?.userId,
    loggedIn: Boolean(token && store.tokenValid(token, 0)),
    expiresAt: token?.expiresAt ? new Date(token.expiresAt).toISOString() : null,
    expired: token ? !store.tokenValid(token) : true,
    loginMethod: token?.session?.method || null,
    loginAccount: token?.session?.account || null,
    loginAt: token?.session?.loginAt || null,
    activeUserId: active?.userId || null,
    activeName: active?.name || null,
    ambiguous: !active && identities.length > 1,
    identities,
  };
  // 连接器 statusMatchJson 约定的字段别名
  payload.valid = payload.loggedIn;

  if (flagBool(flags, 'check')) {
    try {
      const client = new OpenApiClient(profile);
      const op = catalog.resolve('org.tree');
      await client.call(op, { current: 1, pageSize: 1 });
      payload.check = { ok: true };
      payload.loggedIn = true;
    } catch (e) {
      payload.check = { ok: false, message: e.message, type: e.type, subtype: e.subtype };
    }
  }

  if (flagBool(flags, 'json')) return json(payload);

  out(`profile：${payload.profile}`);
  out(`系统：${payload.system.toUpperCase()}　地址：${payload.baseUrl}`);
  out(`认证方式：${payload.authMode}`);
  if (payload.loginMethod) out(`登录方式：${methodLabel(payload.loginMethod)}`);
  if (payload.loginAccount) out(`登录账号：${payload.loginAccount}`);
  if (payload.loginAt) out(`登录时间：${new Date(payload.loginAt).toLocaleString('zh-CN')}`);
  out(`登录状态：${payload.loggedIn ? '已登录' : '未登录或令牌已过期'}`);
  if (payload.expiresAt) out(`令牌到期：${new Date(payload.expiresAt).toLocaleString('zh-CN')}`);
  if (payload.identities.length) {
    out(`身份候选（${payload.identities.length}）：`);
    payload.identities.forEach((x, i) => {
      const mark = payload.activeUserId === x.userId ? '*' : ' ';
      out(`  ${mark} ${i + 1}. ${describe(x)}`);
    });
    if (payload.ambiguous) {
      out('⚠ 尚未选择当前身份，调用前执行 e10 auth identity use <序号|账号|userid>');
    }
  }
  if (payload.check) {
    out(payload.check.ok ? '连通性检查：通过' : `连通性检查：失败 - ${payload.check.message}`);
  }
}

/* --------------------------- 身份管理 --------------------------- */

function identity(positional, flags) {
  const sub = positional[0] || 'list';
  const name = store.resolveProfileName(flagStr(flags, 'profile'));

  if (sub === 'list' || sub === 'ls') {
    const token = store.loadToken(name);
    const list = readIdentities(token);
    const active = activeIdentity(token);
    if (flagBool(flags, 'json')) {
      return json({ ok: true, profile: name, activeUserId: active?.userId || null, ambiguous: !active && list.length > 1, identities: list });
    }
    if (!list.length) {
      out(`profile「${name}」还没有登录身份，先执行 e10 auth login`);
      return;
    }
    out(`profile：${name}　身份数：${list.length}${active ? '' : '　（未选择）'}`);
    list.forEach((x, i) => {
      out(`  ${active && x.userId === active.userId ? '*' : ' '} ${i + 1}. ${describe(x)}`);
    });
    if (!active) {
      out('');
      out('⚠ 该账号关联多个身份，调用前请选择：e10 auth identity use <序号|账号|userid>');
    }
    return;
  }

  if (sub === 'use' || sub === 'switch') {
    const key = positional[1] || flagStr(flags, 'userid') || flagStr(flags, 'account');
    if (!key) throw new E10Error('usage', 'missing_argument', '用法：e10 auth identity use <序号|账号|userid>');
    const res = useIdentity(name, key);
    if (!res.ok && res.reason === 'no_session') {
      throw new E10Error('auth', 'session_missing', `profile「${name}」还没有登录会话`, { hint: '先执行 e10 auth login' });
    }
    if (!res.ok) {
      throw new E10Error('auth', 'identity_not_found', `未找到身份「${key}」`, {
        hint: `可选身份：\n${res.identities.map((x, i) => `  ${i + 1}. ${describe(x)}`).join('\n')}`,
        candidates: res.identities,
      });
    }
    if (flagBool(flags, 'json')) return json({ ok: true, profile: name, identity: res.identity });
    out(`✓ 已切换身份：${describe(res.identity)}`);
    return;
  }

  if (sub === 'remove' || sub === 'rm') {
    const key = positional[1];
    if (!key) throw new E10Error('usage', 'missing_argument', '用法：e10 auth identity remove <序号|账号|userid>');
    const token = store.loadToken(name);
    const list = readIdentities(token);
    const hit = matchIdentity(list, key);
    if (!hit) throw new E10Error('auth', 'identity_not_found', `未找到身份「${key}」`);
    const rest = list.filter((x) => x.userId !== hit.userId);
    const active = activeIdentity(token);
    const patch = { identities: rest };
    if (active?.userId === hit.userId) {
      patch.activeUserId = rest.length === 1 ? rest[0].userId : '';
      patch.userId = rest.length === 1 ? rest[0].userId : '';
    }
    store.patchToken(name, patch);
    out(`✓ 已移除身份：${describe(hit)}`);
    return;
  }

  throw new E10Error('usage', 'unknown_subcommand', `未知子命令：auth identity ${sub}（可用：list / use / remove）`);
}

async function token(positional, flags) {
  const name = store.resolveProfileName(flagStr(flags, 'profile'));
  const profile = store.getProfile(name);
  const code = flagStr(flags, 'code');
  let result;
  if ((profile.system || 'e10') === 'e9') {
    const auth = new E9Auth(profile);
    result = flagBool(flags, 'force') ? await auth.applyToken() : await auth.ensureToken();
  } else {
    const auth = new E10Auth(profile);
    result = code ? await auth.exchangeToken(code) : await auth.ensureToken({ force: flagBool(flags, 'force') });
  }
  if (flagBool(flags, 'json')) return json({ ok: true, token_type: result.tokenType, expiresAt: result.expiresAt });
  out(`access_token：${flagBool(flags, 'reveal') ? result.accessToken : store.mask(result.accessToken)}`);
  out(`到期时间：${new Date(result.expiresAt).toLocaleString('zh-CN')}`);
  if (!flagBool(flags, 'reveal')) out('（加 --reveal 显示明文，仅用于本地调试）');
}

async function refresh(positional, flags) {
  const name = store.resolveProfileName(flagStr(flags, 'profile'));
  const profile = store.getProfile(name);
  const auth = (profile.system || 'e10') === 'e9' ? new E9Auth(profile) : new E10Auth(profile);
  const result = profile.system === 'e9' ? await auth.applyToken() : await auth.refresh();
  out(`✓ 令牌已刷新，到期时间 ${new Date(result.expiresAt).toLocaleString('zh-CN')}`);
  if (flagBool(flags, 'json')) json({ ok: true, expiresAt: result.expiresAt });
}

function setToken(positional, flags) {
  const name = store.resolveProfileName(flagStr(flags, 'profile'));
  if (!store.hasProfile(name)) {
    throw new E10Error('config', 'profile_missing', `profile「${name}」不存在，先用 e10 config init 创建`);
  }
  const value = flagStr(flags, 'token') || positional[0];
  if (!value) throw new E10Error('usage', 'token_required', '用法：e10 auth set-token --token <令牌> [--expires-in 7200]');
  const expiresIn = flagInt(flags, 'expires-in', 7200);
  const profile = store.getProfile(name);
  store.patchToken(name, {
    accessToken: value,
    refreshToken: flagStr(flags, 'refresh-token'),
    expiresAt: Date.now() + expiresIn * 1000,
    tokenType: (profile.system || 'e10') === 'e9' ? 'e9' : 'oauth2',
    baseUrl: profile.baseUrl,
    profile: name,
    session: { method: 'manual', account: '', loginAt: new Date().toISOString() },
  });
  out(`✓ 已写入令牌（${store.mask(value)}），${expiresIn} 秒后过期`);
}

function logout(positional, flags) {
  const cfg = store.loadConfig();
  if (flagBool(flags, 'all')) {
    for (const name of Object.keys(cfg.profiles)) store.clearToken(name);
    out('✓ 已清除全部 profile 的令牌');
    return;
  }
  const name = store.resolveProfileName(flagStr(flags, 'profile'));
  store.clearToken(name);
  out(`✓ 已清除 profile「${name}」的令牌`);
}

async function code(positional, flags) {
  const name = store.resolveProfileName(flagStr(flags, 'profile'));
  const profile = store.getProfile(name);
  if ((profile.system || 'e10') === 'e9') {
    throw new E10Error('usage', 'not_supported', 'E9 没有 code 概念，直接执行 e10 auth token 即可');
  }
  const auth = new E10Auth(profile);
  const value = await auth.fetchCode(flagStr(flags, 'state', 'e10-mcp'));
  if (flagBool(flags, 'json')) return json({ ok: true, code: value });
  out(`code：${value}`);
  out('（10 分钟内有效且仅可使用一次，用 e10 auth token --code <code> 换取令牌）');
}

module.exports = { login, serve, status, identity, token, refresh, setToken, logout, code };
