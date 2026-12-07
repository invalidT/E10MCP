'use strict';

/**
 * E9 / E10 授权认证网关
 *
 * 页面：
 *   GET /login                应用授权登录页（首选入口）：自动识别 E9 / E10 → 直达 OA 授权页 → 保存会话
 *   GET /authorize            高级配置页（手工填写凭据 / 网关对接第三方场景）
 *   GET /oauth/authorize      标准 OAuth2 授权入口（供 CLI / 第三方系统发起）
 *
 * 应用授权登录接口：
 *   POST /api/login/prepare    识别系统并给出登录方式（browser / account），必要时签发 state
 *   POST /api/login/account    账号密码登录（E10: checkAccount + get_logintoken；E9: checkLogin）
 *   POST /api/login/identity   多身份场景下选择本次使用的人员
 *   GET  /api/login/session    查询会话与身份（CLI 轮询用）
 *   GET  /oauth/callback       OA 授权页回调：code 换令牌 → 识别人员 → 保存会话
 *
 * 其它接口：
 *   GET  /healthz                     健康检查
 *   GET  /api/env/detect              识别目标系统是 E9 还是 E10
 *   POST /api/auth/authorize          按参数执行授权（高级配置页使用）
 *   POST /oauth/token                 code 换令牌
 *   POST /api/auth/refresh            刷新指定 profile 的 OA 令牌
 *   GET  /api/auth/status             查询 profile 授权状态
 *   POST /api/auth/logout             清除授权
 *   GET  /api/profiles                列出已授权环境
 *
 * 说明：网关默认只监听 127.0.0.1。会话统一写入 CLI 的配置目录（~/.e10-mcp），
 * 因此浏览器里完成一次登录后，命令行与对话中的智能体可直接复用。
 */

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const store = require('./store');
const cliStore = require('../config');
const { E10Auth } = require('../client/e10auth');
const { E9Auth } = require('../client/e9auth');
const { E10Login } = require('../client/e10login');
const { E9Login } = require('../client/e9login');
const { summarizeSession, readIdentities, matchIdentity } = require('../client/identity');
const { persistSession, sessionPayload } = require('../client/session');
const { request } = require('../http');
const { E10Error } = require('../errors');
const { hostOf, hostSlug } = require('../globalflags');
const pkg = require('../../package.json');

const WEB_DIR = path.join(__dirname, 'web');
const MAX_BODY = 1024 * 1024;

/** 授权页发起的一次性登录上下文：state -> { profile, system, redirectUri, createdAt } */
const pendingLogins = new Map();
const PENDING_TTL = 10 * 60 * 1000;

function isLoopback(req) {
  const addr = req.socket.remoteAddress || '';
  return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(addr);
}

function json(res, status, payload) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

function html(res, status, content) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(content);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new E10Error('usage', 'body_too_large', '请求体过大'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      if (!text) return resolve({});
      const type = req.headers['content-type'] || '';
      if (type.includes('application/x-www-form-urlencoded')) {
        return resolve(Object.fromEntries(new URLSearchParams(text)));
      }
      try {
        resolve(JSON.parse(text));
      } catch (e) {
        reject(new E10Error('usage', 'bad_json', `请求体不是合法 JSON：${e.message}`));
      }
    });
    req.on('error', reject);
  });
}

function buildProfile(input) {
  const system = String(input.system || 'e10').toLowerCase();
  const baseUrl = String(input.baseUrl || '').trim().replace(/\/+$/, '');
  if (!baseUrl) throw new E10Error('usage', 'base_url_required', '请填写系统地址，例如 https://oa.example.com');
  if (!/^https?:\/\//i.test(baseUrl)) throw new E10Error('usage', 'base_url_invalid', '系统地址需以 http:// 或 https:// 开头');

  const name = String(input.profileName || input.profile || 'default');

  if (system === 'e9') {
    const appid = String(input.appid || '').trim();
    const spk = String(input.spk || '').trim();
    const userId = String(input.userId || '').trim();
    if (!appid) throw new E10Error('usage', 'e9_appid_required', 'E9 需要填写 appid');
    if (!spk) throw new E10Error('usage', 'e9_spk_required', 'E9 需要填写应用公钥（spk / appsecret）');
    if (!userId) throw new E10Error('usage', 'e9_userid_required', 'E9 需要填写默认操作人 userid');
    return { name, profile: { name, system: 'e9', baseUrl, authMode: 'appid', userId, e9: { appid, spk, userId } } };
  }

  const authMode = String(input.authMode || 'oauth2').toLowerCase();
  const protocol = String(input.oauthProtocol || 'open').toLowerCase() === 'native' ? 'native' : 'open';
  const profile = {
    name,
    system: 'e10',
    baseUrl,
    authMode,
    oauthProtocol: protocol,
    corpid: String(input.corpid || '').trim(),
    userId: String(input.userId || '').trim() || undefined,
  };
  if (authMode === 'oauth2') {
    if (protocol === 'open' && !profile.corpid) {
      throw new E10Error('usage', 'corpid_required', '开放平台 OAuth2 需要填写 corpid（原生 OAuth2 不需要）');
    }
    if (!input.appKey) throw new E10Error('usage', 'app_key_required', 'E10 OAuth2 需要填写 client_id / app_key');
    if (!input.appSecret) throw new E10Error('usage', 'app_secret_required', 'E10 OAuth2 需要填写 client_secret / app_secret');
    profile.appKey = String(input.appKey).trim();
    profile.appSecret = String(input.appSecret).trim();
    // password 模式（服务端直连，可选）
    if (input.username) profile.username = String(input.username).trim();
    if (input.password) profile.password = String(input.password);
    if (input.redirectUri) profile.redirectUri = String(input.redirectUri).trim();
  } else if (authMode === 'noauth') {
    if (!input.accessToken) throw new E10Error('usage', 'token_required', '无认证方式需要填写永久 access_token');
    profile.accessToken = String(input.accessToken).trim();
  } else if (authMode === 'basic' || authMode === 'normal') {
    if (!input.accessName) throw new E10Error('usage', 'access_name_required', '需要填写 access_name');
    if (!profile.corpid) throw new E10Error('usage', 'corpid_required', '需要填写 corpid');
    profile.accessName = String(input.accessName).trim();
    profile.accessPwd = String(input.accessPwd || '');
    profile.secretKey = String(input.secretKey || '').trim() || undefined;
    profile.pwdHash = String(input.pwdHash || 'md5');
  } else {
    throw new E10Error('usage', 'bad_auth_mode', `未知认证方式：${authMode}`);
  }
  return { name, profile };
}

/** 真正执行 OA 授权，返回 OA 令牌信息 */
async function performAuthorize(profile) {
  if (profile.system === 'e9') {
    const auth = new E9Auth(profile);
    const token = await auth.applyToken();
    return {
      profile,
      oa: {
        accessToken: token.accessToken,
        refreshToken: token.secretToken,
        expiresIn: Math.max(1, Math.round((token.expiresAt - Date.now()) / 1000)),
      },
    };
  }
  const auth = new E10Auth(profile);
  if (profile.authMode === 'oauth2') {
    const token = await auth.fullAuthorize();
    return {
      profile,
      oa: {
        accessToken: token.accessToken,
        refreshToken: token.refreshToken,
        expiresIn: Math.max(1, Math.round((token.expiresAt - Date.now()) / 1000)),
      },
    };
  }
  // 无认证 / Basic / 普通认证：没有独立的令牌换取流程，验证一次凭据可用即可
  const verifyUrl =
    profile.authMode === 'noauth' ? `${profile.baseUrl}/oauth2/ip/getOpenIp` : `${profile.baseUrl}/oauth2/ip/getOpenIp`;
  await request({ method: 'GET', url: verifyUrl, timeout: 15000 }).catch(() => null);
  return { profile, oa: { accessToken: profile.accessToken || profile.accessName, expiresIn: 0 } };
}

function publicProfile(profile, { withSecrets }) {
  const base = {
    system: profile.system,
    baseUrl: profile.baseUrl,
    authMode: profile.authMode,
    oauthProtocol: profile.oauthProtocol || 'open',
    corpid: profile.corpid,
    userId: profile.userId,
    e9: profile.e9,
  };
  if (!withSecrets) return base;
  return {
    ...base,
    appKey: profile.appKey,
    appSecret: profile.appSecret,
    accessToken: profile.accessToken,
    accessName: profile.accessName,
    accessPwd: profile.accessPwd,
    secretKey: profile.secretKey,
    pwdHash: profile.pwdHash,
  };
}

/** 识别目标系统类型（best-effort，不影响授权） */
async function detectSystem(baseUrl) {
  const base = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(base)) return { ok: false, system: 'unknown', message: '地址不合法' };
  const probe = async (p) => {
    try {
      const res = await request({ method: 'GET', url: `${base}${p}`, timeout: 6000 });
      return res;
    } catch {
      return null;
    }
  };
  const e10 = await probe('/oauth2/ip/getOpenIp');
  // 只有真正返回 JSON 才算 E10；E9 对未知路径常回 200 的 HTML 错误页，不能据此判定
  if (e10 && e10.status < 500 && e10.json !== undefined && e10.json !== null) {
    return { ok: true, system: 'e10', message: '检测到 E10 开放平台（OAuth2）' };
  }
  const e9 = await probe('/api/ec/dev/auth/applytoken');
  if (e9 && [200, 400, 405, 500].includes(e9.status)) {
    return { ok: true, system: 'e9', message: '检测到 E9 开放平台（appid + RSA 签名）' };
  }
  return { ok: false, system: 'unknown', message: '未能识别系统类型，请手动选择 E9 / E10' };
}

function renderPage(file, replacements) {
  let content = fs.readFileSync(path.join(WEB_DIR, file), 'utf8');
  for (const [k, v] of Object.entries(replacements || {})) {
    content = content.split(`{{${k}}}`).join(String(v ?? ''));
  }
  return content;
}

/** 内嵌到页面的初始状态（避免 </script> 截断） */
function bootstrapPage(res, status, data) {
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  return html(
    res,
    status,
    renderPage('login.html', {
      BOOTSTRAP: json,
      VERSION: pkg.version,
    }),
  );
}

function originOf(req) {
  const host = req.headers.host || '127.0.0.1';
  return `http://${host}`;
}

function sweepPending() {
  const now = Date.now();
  for (const [k, v] of pendingLogins) {
    if (now - v.createdAt > PENDING_TTL) pendingLogins.delete(k);
  }
}

/** 从请求体里取环境配置：不存在则创建骨架，已存在则只更新地址/系统，绝不覆盖应用凭据 */
function ensureCliProfile(input) {
  const baseUrl = String(input.baseUrl || '').trim().replace(/\/+$/, '');
  if (baseUrl && !/^https?:\/\//i.test(baseUrl)) {
    throw new E10Error('usage', 'base_url_invalid', '系统地址需以 http:// 或 https:// 开头');
  }

  const cfg = cliStore.loadConfig();
  let name = String(input.profile || input.profileName || '').trim();
  if (!name) {
    // 页面手填域名：沿用当前环境；指向另一个站点时按域名派生，多套 OA 互不覆盖
    name = cfg.current && cfg.profiles[cfg.current] ? cfg.current : 'default';
    const cur = cfg.profiles[name];
    if (cur && cur.baseUrl && baseUrl && hostOf(cur.baseUrl) !== hostOf(baseUrl)) {
      name = hostSlug(hostOf(baseUrl));
    }
  }

  if (!cliStore.hasProfile(name)) {
    if (!baseUrl) throw new E10Error('usage', 'base_url_required', '首次登录请提供 OA 系统地址');
    const system = String(input.system || 'e10').toLowerCase() === 'e9' ? 'e9' : 'e10';
    cliStore.upsertProfile(
      name,
      { system, baseUrl, authMode: system === 'e9' ? 'appid' : 'oauth2' },
      { makeCurrent: true },
    );
  } else if (baseUrl) {
    const patch = { baseUrl };
    if (input.system) patch.system = String(input.system).toLowerCase() === 'e9' ? 'e9' : 'e10';
    cliStore.upsertProfile(name, patch);
  }
  return cliStore.getProfile(name);
}

/**
 * 会话落库：令牌 + 登录方式 + 身份候选一起写入 tokens/<profile>.json。
 * 实现见 client/session.js（CLI 与网关共用同一套写入逻辑）。
 */

function createHandler(opts) {
  return async function handler(req, res) {
    const url = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
    const p = url.pathname;

    try {
      if (req.method === 'OPTIONS') {
        res.writeHead(204, {
          'Access-Control-Allow-Origin': isLoopback(req) ? '*' : 'null',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization',
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        });
        return res.end();
      }

      if (p === '/healthz') {
        return json(res, 200, { ok: true, name: pkg.name, version: pkg.version, system: process.platform });
      }

      if (p === '/' || p === '/index.html') {
        res.writeHead(302, { Location: '/login' });
        return res.end();
      }

      if (p === '/authorize' || p === '/oauth/authorize') {
        const redirectUri = url.searchParams.get('redirect_uri') || '';
        const state = url.searchParams.get('state') || '';
        const clientId = url.searchParams.get('client_id') || (p === '/authorize' ? 'manual' : '');
        return html(
          res,
          200,
          renderPage('authorize.html', {
            REDIRECT_URI: JSON.stringify(redirectUri),
            STATE: JSON.stringify(state),
            CLIENT_ID: JSON.stringify(clientId),
            PROFILE: JSON.stringify(url.searchParams.get('profile') || ''),
            SYSTEM: JSON.stringify(url.searchParams.get('system') || ''),
            VERSION: pkg.version,
          }),
        );
      }

      if (p === '/login' && req.method === 'GET') {
        const cfg = cliStore.loadConfig();
        const profileName = url.searchParams.get('profile') || cfg.current || 'default';
        const exists = cliStore.hasProfile(profileName);
        const profile = exists ? cliStore.getProfile(profileName) : null;
        return bootstrapPage(res, 200, {
          profile: profileName,
          system: url.searchParams.get('system') || profile?.system || '',
          baseUrl: url.searchParams.get('baseUrl') || profile?.baseUrl || '',
          view: url.searchParams.get('view') || (profile?.baseUrl ? 'browser' : 'setup'),
        });
      }

      if (p === '/api/login/prepare' && req.method === 'POST') {
        const body = await readBody(req);
        const baseUrl = String(body.baseUrl || '').trim().replace(/\/+$/, '');
        if (!baseUrl) throw new E10Error('usage', 'base_url_required', '请提供 OA 系统地址');
        if (!/^https?:\/\//i.test(baseUrl)) throw new E10Error('usage', 'base_url_invalid', '系统地址需以 http:// 或 https:// 开头');

        let system = String(body.system || '').toLowerCase();
        let detect = '';
        if (system !== 'e9' && system !== 'e10') {
          const d = await detectSystem(baseUrl);
          system = d.ok ? d.system : 'e10';
          detect = d.message;
        }

        const profile = ensureCliProfile({ ...body, baseUrl, system });
        const name = profile.name;

        if (system === 'e9') {
          const miss = [!profile.e9?.appid && 'appid', !profile.e9?.spk && 'spk'].filter(Boolean);
          if (miss.length) {
            return json(res, 200, {
              ok: true,
              profile: name,
              system: 'e9',
              baseUrl,
              mode: 'credentials',
              detect,
              missing: miss,
              reason: `该 E9 环境还没有登记应用凭据（缺少 ${miss.join(' / ')}），填写后即可用 OA 账号登录`,
              needsAppCredentials: true,
            });
          }
          return json(res, 200, {
            ok: true,
            profile: name,
            system: 'e9',
            baseUrl,
            mode: 'account',
            detect,
            reason: 'E9 没有面向第三方的 OAuth 授权页，使用本网关提供的应用授权登录页（凭 OA 账号登录）',
          });
        }

        const native = String(profile.oauthProtocol || 'open').toLowerCase() === 'native';
        const missing = (native ? ['appKey', 'appSecret'] : ['appKey', 'appSecret', 'corpid']).filter((k) => !profile[k]);
        if (missing.length) {
          return json(res, 200, {
            ok: true,
            profile: name,
            system: 'e10',
            baseUrl,
            mode: 'credentials',
            detect,
            missing,
            reason: `该环境还没有登记应用凭据（缺少 ${missing.join(' / ')}），填写后自动跳转 OA 授权页登录`,
            needsAppCredentials: true,
          });
        }

        const login = new E10Login(profile);
        const redirectUri = `${originOf(req)}/oauth/callback`;
        const stateKey = crypto.randomBytes(16).toString('hex');
        const authorizeUrl = login.buildAuthorizeUrl({ redirectUri, state: stateKey });
        pendingLogins.set(stateKey, { profile: name, system: 'e10', redirectUri, createdAt: Date.now() });
        sweepPending();

        let mode = 'browser';
        let reason = '';
        if (!body.force) {
          const probe = await login.probeAuthorizePage({ redirectUri, state: stateKey });
          mode = probe.mode;
          reason = probe.reason || '';
        }
        return json(res, 200, {
          ok: true,
          profile: name,
          system: 'e10',
          baseUrl,
          mode,
          detect,
          reason,
          authorizeUrl: mode === 'browser' ? authorizeUrl : '',
          autoRedirect: mode === 'browser',
        });
      }

      if (p === '/api/login/profile' && req.method === 'POST') {
        if (!isLoopback(req)) throw new E10Error('auth', 'loopback_only', '只允许在本机补录应用凭据');
        const body = await readBody(req);
        const name = String(body.profile || cliStore.loadConfig().current || 'default');
        if (!cliStore.hasProfile(name)) {
          throw new E10Error('config', 'profile_missing', `环境「${name}」不存在`, {
            hint: '请先在授权页填写系统地址',
          });
        }
        const profile = cliStore.getProfile(name);
        const patch = {};
        const take = (key, target) => {
          const v = String(body[key] || '').trim();
          if (v) patch[target || key] = v;
        };
        take('appKey');
        take('appSecret');
        take('corpid');
        take('oauthProtocol');
        take('username');
        take('password');
        take('redirectUri');
        take('accessName');
        take('accessPwd');
        take('secretKey');
        if (body.appid || body.spk) {
          patch.e9 = { ...(profile.e9 || {}) };
          if (body.appid) patch.e9.appid = String(body.appid).trim();
          if (body.spk) patch.e9.spk = String(body.spk).trim();
        }
        if (!Object.keys(patch).length) {
          throw new E10Error('usage', 'nothing_to_update', '没有需要保存的字段');
        }
        cliStore.upsertProfile(name, patch);
        return json(res, 200, { ok: true, profile: name });
      }

      if (p === '/api/login/account' && req.method === 'POST') {
        const body = await readBody(req);
        const account = String(body.account || '').trim();
        const password = String(body.password || '');
        if (!account || !password) throw new E10Error('usage', 'credentials_required', '请提供账号与密码');

        const profile = ensureCliProfile(body);
        const system = profile.system === 'e9' ? 'e9' : 'e10';

        if (system === 'e9') {
          const login = new E9Login(profile);
          const result = await login.identitiesFromAccount({ account, password });
          const token = await new E9Auth(profile).applyToken();
          const saved = persistSession(profile.name, {
            accessToken: token.accessToken,
            refreshToken: token.secretToken,
            expiresIn: Math.max(1, Math.round((token.expiresAt - Date.now()) / 1000)),
            method: 'e9-login',
            account,
            cookie: result.cookie,
            identities: result.identities,
          });
          return json(res, 200, {
            ok: true,
            profile: profile.name,
            system,
            identities: result.identities,
            session: { ...summarizeSession(saved), system, baseUrl: profile.baseUrl },
          });
        }

        const login = new E10Login(profile);
        const result = await login.identitiesFromAccount({ account, password });
        const token = await new E10Auth(profile).ensureToken();
        const saved = persistSession(profile.name, {
          accessToken: token.accessToken,
          refreshToken: token.refreshToken,
          expiresIn: Math.max(1, Math.round((token.expiresAt - Date.now()) / 1000)),
          method: 'account',
          account,
          identities: result.identities,
        });
        return json(res, 200, {
          ok: true,
          profile: profile.name,
          system,
          identities: result.identities,
          session: { ...summarizeSession(saved), system, baseUrl: profile.baseUrl },
        });
      }

      if (p === '/api/login/identity' && req.method === 'POST') {
        const body = await readBody(req);
        const name = body.profile || cliStore.loadConfig().current || 'default';
        const token = cliStore.loadToken(name);
        if (!token) throw new E10Error('auth', 'session_missing', '当前环境还没有登录会话', { hint: '先执行 e10 auth login' });
        const list = readIdentities(token);
        const hit = matchIdentity(list, body.userId || body.account || body.name);
        if (!hit) {
          throw new E10Error('auth', 'identity_not_found', `未找到身份「${body.userId || body.account || ''}」`, {
            hint: `可选身份：${list.map((x) => `${x.name || ''}(${x.userId})`).join('、')}`,
            candidates: list,
          });
        }
        cliStore.patchToken(name, { activeUserId: hit.userId, userId: hit.userId });
        return json(res, 200, { ok: true, profile: name, identity: hit, session: summarizeSession(cliStore.loadToken(name)) });
      }

      if (p === '/api/login/session' && req.method === 'GET') {
        const name = url.searchParams.get('profile') || cliStore.loadConfig().current || 'default';
        return json(res, 200, sessionPayload(name));
      }

      if (p === '/oauth/callback' && req.method === 'GET') {
        const code = url.searchParams.get('code');
        const stateKey = url.searchParams.get('state') || '';
        const oaError = url.searchParams.get('error');
        const rec = pendingLogins.get(stateKey);

        if (oaError) {
          return bootstrapPage(res, 400, {
            view: 'browser',
            error: { message: `OA 拒绝了本次授权：${oaError}`, hint: url.searchParams.get('error_description') || '' },
          });
        }
        if (!rec) {
          return bootstrapPage(res, 400, {
            view: 'setup',
            error: { message: '授权上下文已失效（可能超时或重复使用）', hint: '请回到终端重新执行 e10 auth login' },
          });
        }
        pendingLogins.delete(stateKey);
        const profile = cliStore.getProfile(rec.profile);
        if (!code) {
          return bootstrapPage(res, 400, {
            profile: rec.profile,
            system: 'e10',
            baseUrl: profile.baseUrl,
            view: 'browser',
            error: { message: 'OA 未返回授权码', hint: '确认应用的 redirect_uri 白名单已包含本网关回调地址' },
          });
        }

        try {
          // redirect_uri 必须与授权请求一致（E10 原生 OAuth2 换票强校验）
          const redirectUri = rec.redirectUri || `${originOf(req)}/oauth/callback`;
          const token = await new E10Auth(profile).exchangeToken(code, { redirectUri });
          const identities = await new E10Login(profile).whoami(token.accessToken, {});
          const saved = persistSession(rec.profile, {
            accessToken: token.accessToken,
            refreshToken: token.refreshToken,
            expiresIn: Math.max(1, Math.round((token.expiresAt - Date.now()) / 1000)),
            method: 'oauth2-browser',
            account: '',
            identities,
          });
          return bootstrapPage(res, 200, {
            profile: rec.profile,
            system: 'e10',
            baseUrl: profile.baseUrl,
            view: identities.length > 1 ? 'identity' : 'done',
            identities,
            session: { ...summarizeSession(saved), system: 'e10', baseUrl: profile.baseUrl },
          });
        } catch (e) {
          return bootstrapPage(res, 400, {
            profile: rec.profile,
            system: 'e10',
            baseUrl: profile.baseUrl,
            view: 'browser',
            error: { message: e.message || '使用授权码换取令牌失败', hint: e.hint || '' },
          });
        }
      }

      if (p === '/api/env/detect' && req.method === 'GET') {
        const result = await detectSystem(url.searchParams.get('baseUrl'));
        return json(res, 200, result);
      }

      if (p === '/api/auth/authorize' && req.method === 'POST') {
        const body = await readBody(req);
        const { name, profile } = buildProfile(body);
        const { profile: authorized, oa } = await performAuthorize(profile);
        store.saveProfile(name, authorized);

        const redirectUri = body.redirect_uri || body.redirectUri;
        let redirect;
        if (redirectUri) {
          const code = store.issueCode({ profile: name, redirectUri, clientId: body.client_id, state: body.state });
          const target = new URL(redirectUri);
          target.searchParams.set('code', code);
          if (body.state) target.searchParams.set('state', String(body.state));
          redirect = target.toString();
        }
        return json(res, 200, {
          ok: true,
          profile: name,
          system: authorized.system,
          baseUrl: authorized.baseUrl,
          oa: { accessToken: oa.accessToken ? mask(oa.accessToken) : undefined, expiresIn: oa.expiresIn },
          redirect,
        });
      }

      if (p === '/oauth/token' && req.method === 'POST') {
        const body = await readBody(req);
        const grant = body.grant_type || 'authorization_code';
        if (grant !== 'authorization_code') {
          return json(res, 400, { ok: false, error: { type: 'usage', subtype: 'unsupported_grant', message: '仅支持 authorization_code' } });
        }
        const rec = store.consumeCode(body.code, body.redirect_uri);
        if (!rec) {
          return json(res, 400, {
            ok: false,
            error: { type: 'auth', subtype: 'code_invalid', message: 'code 无效、已使用或已过期（5 分钟）' },
          });
        }
        const profile = store.getProfile(rec.profile);
        if (!profile) {
          return json(res, 400, { ok: false, error: { type: 'auth', subtype: 'profile_missing', message: '授权环境不存在' } });
        }
        // 重新取一次 OA 令牌，保证返回给调用方的令牌是新鲜的
        const { oa } = await performAuthorize(profile);
        store.saveProfile(rec.profile, profile);
        const { token, ttlSec } = store.issueToken(rec.profile);
        const withSecrets = isLoopback(req);
        return json(res, 200, {
          ok: true,
          access_token: token,
          token_type: 'Bearer',
          expires_in: ttlSec,
          profile: publicProfile(profile, { withSecrets }),
          oa: isLoopback(req) ? oa : { expiresIn: oa.expiresIn },
        });
      }

      if (p === '/api/auth/refresh' && req.method === 'POST') {
        const body = await readBody(req);
        const profile = store.getProfile(body.profile);
        if (!profile) return json(res, 404, { ok: false, error: { type: 'auth', subtype: 'profile_missing', message: '未找到该环境' } });
        const { oa } = await performAuthorize(profile);
        return json(res, 200, { ok: true, profile: profile.name, expiresIn: oa.expiresIn, oa: { accessToken: mask(oa.accessToken), expiresIn: oa.expiresIn } });
      }

      if (p === '/api/auth/status' && req.method === 'GET') {
        const name = url.searchParams.get('profile');
        const profile = store.getProfile(name);
        if (!profile) return json(res, 404, { ok: false, error: { type: 'auth', subtype: 'profile_missing', message: '未找到该环境' } });
        return json(res, 200, {
          ok: true,
          profile: profile.name,
          system: profile.system,
          baseUrl: profile.baseUrl,
          authMode: profile.authMode,
          updatedAt: profile.updatedAt,
        });
      }

      if (p === '/api/auth/logout' && req.method === 'POST') {
        const body = await readBody(req);
        if (body.token) store.revokeToken(body.token);
        return json(res, 200, { ok: true });
      }

      if (p === '/api/profiles' && req.method === 'GET') {
        return json(res, 200, { ok: true, profiles: store.listProfiles() });
      }

      return json(res, 404, { ok: false, error: { type: 'usage', subtype: 'not_found', message: `未找到路由：${p}` } });
    } catch (e) {
      const payload = e instanceof E10Error ? e.toJSON() : { ok: false, error: { type: 'unknown', message: e.message } };
      const status = e.type === 'usage' ? 400 : e.type === 'auth' ? 401 : e.type === 'config' ? 400 : 500;
      return json(res, status, payload);
    }
  };
}

function mask(value) {
  if (!value) return '';
  const s = String(value);
  return s.length <= 10 ? `${s.slice(0, 2)}****` : `${s.slice(0, 4)}****${s.slice(-4)}`;
}

function startServer({ port = 17680, host = '127.0.0.1', quiet = false } = {}) {
  // CLI 的 --base-url 已写入 profile，网关内一律以落盘配置为准，
  // 避免环境变量把多个环境的 baseUrl 串成同一个。
  const savedBaseUrl = process.env.E10_BASE_URL;
  delete process.env.E10_BASE_URL;
  const restoreEnv = () => {
    if (savedBaseUrl !== undefined) process.env.E10_BASE_URL = savedBaseUrl;
  };

  return new Promise((resolve, reject) => {
    const server = http.createServer(createHandler({ host }));
    server.once('error', (e) => {
      restoreEnv();
      reject(e);
    });
    server.listen(port, host, () => {
      const actual = server.address().port;
      const url = `http://${host === '0.0.0.0' ? '127.0.0.1' : host}:${actual}`;
      if (!quiet) {
        process.stdout.write(`[e10-auth] 授权网关已启动 ${url}\n`);
      }
      resolve({
        server,
        url,
        port: actual,
        close: () =>
          new Promise((r) => {
            server.close(() => {
              restoreEnv();
              r();
            });
          }),
      });
    });
  });
}

module.exports = { startServer, createHandler, detectSystem, buildProfile, performAuthorize };
