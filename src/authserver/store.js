'use strict';

/**
 * 授权网关的服务端存储：
 *   profiles —— 在网关完成授权的 OA 环境（含凭据，文件权限 0600）
 *   codes    —— 一次性授权码（5 分钟）
 *   tokens   —— 网关签发的访问令牌（供第三方系统调用 /api/auth/* 使用）
 */

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');

function homeDir() {
  return process.env.E10_MCP_HOME ? path.resolve(process.env.E10_MCP_HOME) : path.join(os.homedir(), '.e10-mcp');
}

const DIR = path.join(homeDir(), 'gateway');
const FILE = path.join(DIR, 'profiles.json');

const codes = new Map();
const tokens = new Map();

function ensureDir() {
  if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
}

function loadAll() {
  if (!fs.existsSync(FILE)) return {};
  try {
    return JSON.parse(fs.readFileSync(FILE, 'utf8'));
  } catch {
    return {};
  }
}

function saveAll(data) {
  ensureDir();
  const tmp = `${FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmp, FILE);
}

function saveProfile(name, profile) {
  const all = loadAll();
  all[name] = { ...(all[name] || {}), ...profile, name, updatedAt: new Date().toISOString() };
  saveAll(all);
  return all[name];
}

function getProfile(name) {
  const all = loadAll();
  return name ? all[name] : all[Object.keys(all)[0]];
}

function listProfiles() {
  return Object.values(loadAll()).map((p) => ({
    name: p.name,
    system: p.system,
    baseUrl: p.baseUrl,
    authMode: p.authMode,
    userId: p.userId || p.e9?.userId,
    updatedAt: p.updatedAt,
  }));
}

function issueCode({ profile, redirectUri, clientId, state }) {
  const code = crypto.randomBytes(24).toString('hex');
  codes.set(code, { profile, redirectUri, clientId, state, expiresAt: Date.now() + 5 * 60 * 1000, used: false });
  return code;
}

function consumeCode(code, redirectUri) {
  const rec = codes.get(code);
  if (!rec) return null;
  if (rec.used) return null;
  if (Date.now() > rec.expiresAt) {
    codes.delete(code);
    return null;
  }
  if (redirectUri && rec.redirectUri && redirectUri !== rec.redirectUri) return null;
  rec.used = true;
  codes.delete(code);
  return rec;
}

function issueToken(profile, ttlSec = 7200) {
  const token = crypto.randomBytes(24).toString('hex');
  tokens.set(token, { profile, expiresAt: Date.now() + ttlSec * 1000 });
  return { token, ttlSec };
}

function verifyToken(token) {
  const rec = tokens.get(token);
  if (!rec || Date.now() > rec.expiresAt) return null;
  return rec;
}

function revokeToken(token) {
  return tokens.delete(token);
}

module.exports = {
  homeDir,
  saveProfile,
  getProfile,
  listProfiles,
  issueCode,
  consumeCode,
  issueToken,
  verifyToken,
  revokeToken,
  codes,
  tokens,
};
