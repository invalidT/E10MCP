'use strict';

/**
 * 配置与凭据存储。
 *
 * 目录结构（默认 ~/.e10-mcp，可用环境变量 E10_MCP_HOME 覆盖）：
 *   config.json          profile 配置（含 app_key/app_secret 等，权限 0600）
 *   tokens/<name>.json   访问令牌缓存（权限 0600）
 *
 * 设计约束：
 *   1. 令牌与配置分离，便于令牌过期后只刷新 token，不动配置；
 *   2. 所有落盘文件使用 0600，目录 0700；
 *   3. profile 支持多个（多套 OA 环境），current 指向默认 profile。
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { E10Error } = require('./errors');

const CONFIG_VERSION = 1;

function homeDir() {
  return process.env.E10_MCP_HOME
    ? path.resolve(process.env.E10_MCP_HOME)
    : path.join(os.homedir(), '.e10-mcp');
}

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

function readJson(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    throw new E10Error('config', 'config_corrupted', `配置文件解析失败：${file}（${err.message}）`);
  }
}

function writeJsonSecure(file, data) {
  ensureDir(path.dirname(file));
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmp, file);
  try {
    fs.chmodSync(file, 0o600);
  } catch {
    /* Windows 下 chmod 语义有限，忽略 */
  }
}

function configPath() {
  return path.join(homeDir(), 'config.json');
}

function tokenPath(name) {
  return path.join(homeDir(), 'tokens', `${name || 'default'}.json`);
}

function loadConfig() {
  const cfg = readJson(configPath(), null);
  if (!cfg) return { version: CONFIG_VERSION, current: 'default', profiles: {} };
  if (!cfg.profiles) cfg.profiles = {};
  if (!cfg.current) cfg.current = Object.keys(cfg.profiles)[0] || 'default';
  return cfg;
}

function saveConfig(cfg) {
  writeJsonSecure(configPath(), cfg);
  return cfg;
}

function resolveProfileName(explicit) {
  if (explicit && explicit !== true) return String(explicit);
  if (process.env.E10_PROFILE) return process.env.E10_PROFILE;
  return loadConfig().current || 'default';
}

/**
 * 读取 profile：配置文件 + 环境变量覆盖（便于 CI / 容器场景注入）。
 * 环境变量：E10_BASE_URL、E10_CORPID、E10_APP_KEY、E10_APP_SECRET、E10_USER_ID
 * 原生 OAuth2：E10_OAUTH_PROTOCOL=native 时 client_id/client_secret 复用 E10_APP_KEY/E10_APP_SECRET；
 *             password 模式另需 E10_USERNAME / E10_PASSWORD，回调 E10_REDIRECT_URI。
 */
function getProfile(name) {
  const cfg = loadConfig();
  const profileName = resolveProfileName(name);
  const profile = cfg.profiles[profileName];
  if (!profile) {
    throw new E10Error(
      'config',
      'profile_missing',
      `未找到 profile「${profileName}」。先执行：e10 config init --base-url <OA地址> --app-key <key> --app-secret <secret> --corpid <corpid>`,
      { profile: profileName, knownProfiles: Object.keys(cfg.profiles) },
    );
  }
  const merged = { ...profile, name: profileName };
  if (process.env.E10_BASE_URL) merged.baseUrl = process.env.E10_BASE_URL;
  if (process.env.E10_CORPID) merged.corpid = process.env.E10_CORPID;
  if (process.env.E10_APP_KEY) merged.appKey = process.env.E10_APP_KEY;
  if (process.env.E10_APP_SECRET) merged.appSecret = process.env.E10_APP_SECRET;
  if (process.env.E10_USER_ID) merged.userId = process.env.E10_USER_ID;
  if (process.env.E10_OAUTH_PROTOCOL) merged.oauthProtocol = process.env.E10_OAUTH_PROTOCOL.toLowerCase();
  if (process.env.E10_USERNAME) merged.username = process.env.E10_USERNAME;
  if (process.env.E10_PASSWORD) merged.password = process.env.E10_PASSWORD;
  if (process.env.E10_REDIRECT_URI) merged.redirectUri = process.env.E10_REDIRECT_URI;
  return merged;
}

function hasProfile(name) {
  const cfg = loadConfig();
  return Boolean(cfg.profiles[resolveProfileName(name)]);
}

function upsertProfile(name, patch, { makeCurrent = false } = {}) {
  const cfg = loadConfig();
  const profileName = String(name || cfg.current || 'default');
  const now = new Date().toISOString();
  const prev = cfg.profiles[profileName] || { createdAt: now };
  cfg.profiles[profileName] = {
    ...prev,
    ...patch,
    name: profileName,
    updatedAt: now,
  };
  if (makeCurrent || !cfg.current || !cfg.profiles[cfg.current]) cfg.current = profileName;
  saveConfig(cfg);
  return cfg.profiles[profileName];
}

function removeProfile(name) {
  const cfg = loadConfig();
  const profileName = String(name);
  if (!cfg.profiles[profileName]) return false;
  delete cfg.profiles[profileName];
  if (cfg.current === profileName) cfg.current = Object.keys(cfg.profiles)[0] || 'default';
  saveConfig(cfg);
  const tf = tokenPath(profileName);
  if (fs.existsSync(tf)) fs.rmSync(tf, { force: true });
  return true;
}

function setCurrent(name) {
  const cfg = loadConfig();
  if (!cfg.profiles[name]) {
    throw new E10Error('config', 'profile_missing', `profile「${name}」不存在`, {
      knownProfiles: Object.keys(cfg.profiles),
    });
  }
  cfg.current = name;
  saveConfig(cfg);
  return name;
}

/* ----------------------------- token 缓存 ----------------------------- */

function loadToken(name) {
  return readJson(tokenPath(name), null);
}

function saveToken(name, token) {
  const payload = { ...token, savedAt: new Date().toISOString() };
  writeJsonSecure(tokenPath(name), payload);
  return payload;
}

function clearToken(name) {
  const file = tokenPath(name);
  if (fs.existsSync(file)) fs.rmSync(file, { force: true });
}

/**
 * 局部更新令牌文件（会话信息、身份列表等增量字段）。
 * 与 saveToken 的区别：saveToken 覆盖整个文件，patchToken 在现有内容上合并。
 */
function patchToken(name, patch) {
  const current = loadToken(name) || {};
  const next = { ...current, ...(patch || {}), savedAt: new Date().toISOString() };
  writeJsonSecure(tokenPath(name), next);
  return next;
}

/** 令牌是否可用（预留 60 秒安全边界） */
function tokenValid(token, marginSec = 60) {
  if (!token || !token.accessToken) return false;
  if (!token.expiresAt) return true;
  return Date.now() + marginSec * 1000 < token.expiresAt;
}

/** 敏感值脱敏展示：保留首尾各 4 位 */
function mask(value) {
  if (!value) return '';
  const s = String(value);
  if (s.length <= 10) return `${s.slice(0, 2)}****`;
  return `${s.slice(0, 4)}****${s.slice(-4)}`;
}

module.exports = {
  homeDir,
  configPath,
  tokenPath,
  loadConfig,
  saveConfig,
  getProfile,
  hasProfile,
  upsertProfile,
  removeProfile,
  setCurrent,
  resolveProfileName,
  loadToken,
  saveToken,
  patchToken,
  clearToken,
  tokenValid,
  mask,
  writeJsonSecure,
  readJson,
};
