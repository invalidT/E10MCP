'use strict';

/**
 * 全局参数：可以写在子命令之前或之后，等价生效。
 *
 *   e10 --base-url https://oa.example.com auth login
 *   e10 auth login --base-url oa.example.com
 *
 * 语义（对齐连接器 cli.json 的约定）：
 *   --base-url <域名>       只需要域名即可完成授权与后续调用，协议缺省补 https://
 *   --profile <名称>         指定环境；不给则按域名自动派生，便于多套 OA 并存
 *   --is-connector true     连接器模式：不自开浏览器，只输出授权地址并阻塞等待宿主完成
 *   --agent_type <标识>      调用方标识（workbuddy 等），仅记录，不影响流程
 *
 * 应用凭据（app_key / app_secret / corpid、E9 appid / spk）由管理员部署时配置一次；
 * 换域名时自动沿用当前环境的应用凭据，终端用户只需要给域名。
 */

const store = require('./config');
const { flagStr } = require('./args');

/** 补协议、去尾斜杠；保留部署子路径（如 https://oa.example.com/oa）；非法输入返回空串 */
function normalizeBaseUrl(raw) {
  let s = String(raw || '').trim();
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    if (!u.hostname) return '';
    const subPath = u.pathname.replace(/\/+$/, '');
    return `${u.protocol}//${u.host}${subPath}`;
  } catch {
    return '';
  }
}

function hostOf(url) {
  try {
    return new URL(url).host;
  } catch {
    return '';
  }
}

/** oa.example.com:443 -> oa_example_com_443（可用作 profile 名与文件名） */
function hostSlug(host) {
  return (
    String(host || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'default'
  );
}

function isConnectorMode() {
  return process.env.E10_CONNECTOR === '1';
}

/** 新建环境时沿用的应用级凭据（不含 baseUrl / 令牌） */
const CREDENTIAL_KEYS = [
  'system',
  'authMode',
  'appKey',
  'appSecret',
  'corpid',
  'accessName',
  'accessPwd',
  'secretKey',
  'pwdHash',
  'accessToken',
  'userId',
  'e9',
];

function deriveProfileName({ explicit, baseUrl, profiles, current }) {
  if (explicit) return explicit;
  const cur = profiles[current] || null;
  if (!cur) return 'default';
  // 同一套 OA（含改端口）或还没填地址：沿用当前环境，避免到处建新 profile
  if (!cur.baseUrl || hostOf(cur.baseUrl) === hostOf(baseUrl)) return current;
  return hostSlug(hostOf(baseUrl));
}

/**
 * 解析全局参数并落地环境配置。
 * @returns {{baseUrl:string, profile:string, reusedCredentials:boolean}|null}
 */
function applyGlobalFlags(flags) {
  const rawConn = flags['is-connector'];
  if (rawConn !== undefined) {
    const on = rawConn === true ? true : !/^(0|false|no|off)$/i.test(String(rawConn));
    if (on) process.env.E10_CONNECTOR = '1';
    else delete process.env.E10_CONNECTOR;
  }
  if (process.env.E10_IS_CONNECTOR === '1') process.env.E10_CONNECTOR = '1';

  const agent = flagStr(flags, 'agent_type') || flagStr(flags, 'agent-type');
  if (agent) process.env.E10_AGENT_TYPE = agent;

  const rawBase = flagStr(flags, 'base-url') || flagStr(flags, 'url');
  if (!rawBase) return null;
  const baseUrl = normalizeBaseUrl(rawBase);
  if (!baseUrl) return null;

  const explicit = flagStr(flags, 'profile');
  const profiles = store.loadConfig().profiles || {};
  const current = store.resolveProfileName(explicit);
  const target = deriveProfileName({ explicit, baseUrl, profiles, current });

  let reusedCredentials = false;
  if (!profiles[target]) {
    const seed = { baseUrl };
    const from = profiles[current];
    if (from) {
      for (const k of CREDENTIAL_KEYS) {
        if (from[k] !== undefined && from[k] !== '') seed[k] = from[k];
      }
      reusedCredentials = Boolean(seed.appKey || seed.e9?.appid);
    }
    if (!seed.system) seed.system = 'e10';
    if (!seed.authMode) seed.authMode = seed.system === 'e9' ? 'appid' : 'oauth2';
    store.upsertProfile(target, seed, { makeCurrent: true });
  } else {
    store.upsertProfile(target, { baseUrl }, { makeCurrent: true });
  }

  process.env.E10_BASE_URL = baseUrl;
  process.env.E10_PROFILE = target;
  return { baseUrl, profile: target, reusedCredentials };
}

module.exports = {
  applyGlobalFlags,
  normalizeBaseUrl,
  hostOf,
  hostSlug,
  isConnectorMode,
};
