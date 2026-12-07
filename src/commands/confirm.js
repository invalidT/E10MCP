'use strict';

/**
 * 写操作两段式确认：prepare 生成 continuation，apply 校验后执行。
 *
 * continuation = base64url(payload).base64url(hmac)
 * payload 绑定：operation / 入参指纹 / baseUrl / profile / userId / 过期时间。
 * 签名密钥本机生成并保存在配置目录（0600），进程重启后仍可校验。
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { E10Error } = require('../errors');
const store = require('../config');

const DEFAULT_TTL_SECONDS = 300; // 5 分钟

function configHome() {
  const home = process.env.E10_MCP_HOME || path.join(require('node:os').homedir(), '.e10-mcp');
  if (!fs.existsSync(home)) fs.mkdirSync(home, { recursive: true, mode: 0o700 });
  return home;
}

/** 签名密钥：首次生成，持久化到本机配置目录 */
function signingKey() {
  const file = path.join(configHome(), '.confirm.key');
  if (fs.existsSync(file)) return fs.readFileSync(file);
  const key = crypto.randomBytes(32);
  fs.writeFileSync(file, key, { mode: 0o600 });
  return key;
}

function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
}

function fingerprint(value) {
  return crypto.createHash('sha256').update(stableStringify(value)).digest('hex').slice(0, 32);
}

/**
 * 生成 continuation。
 * @param {object} args
 * @param {string} args.operation 接口 id
 * @param {object} args.input 业务入参
 * @param {object} args.context { baseUrl, profile, userId, authIn }
 * @param {number} [args.ttlSeconds] 有效期
 */
function issue({ operation, input, context, ttlSeconds = DEFAULT_TTL_SECONDS }) {
  const payload = {
    op: operation,
    fp: fingerprint(input),
    base: context.baseUrl || '',
    profile: context.profile || '',
    uid: context.userId || '',
    exp: Date.now() + ttlSeconds * 1000,
    nonce: crypto.randomBytes(8).toString('hex'),
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', signingKey()).update(body).digest('base64url');
  return { token: `${body}.${sig}`, expiresAt: payload.exp, expiresInSeconds: ttlSeconds };
}

/**
 * 校验 continuation。失败抛 E10Error('usage', ...)。
 * @returns {{operation:string, context:object}}
 */
function verify(token, { operation, input, context }) {
  if (!token || typeof token !== 'string' || !token.includes('.')) {
    throw new E10Error('usage', 'continuation_invalid', '缺少或无效的 continuation，请先执行 prepare');
  }
  const [body, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', signingKey()).update(body).digest('base64url');
  const a = Buffer.from(sig || '');
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new E10Error('usage', 'continuation_invalid', 'continuation 签名校验失败，禁止执行');
  }
  let payload;
  try {
    payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    throw new E10Error('usage', 'continuation_invalid', 'continuation 内容损坏');
  }
  if (Date.now() > payload.exp) {
    throw new E10Error('usage', 'continuation_expired', 'continuation 已过期，请重新执行 prepare');
  }
  if (payload.op !== operation) {
    throw new E10Error('usage', 'continuation_mismatch', 'continuation 对应的接口与本次调用不一致');
  }
  const fp = fingerprint(input);
  if (payload.fp !== fp) {
    throw new E10Error('usage', 'continuation_mismatch', '业务入参已变化，请重新执行 prepare');
  }
  for (const [key, field] of [['baseUrl', 'base'], ['profile', 'profile'], ['userId', 'uid']]) {
    if ((context[key] || '') !== (payload[field] || '')) {
      throw new E10Error('usage', 'continuation_mismatch', `上下文已变化（${key}），请重新执行 prepare`);
    }
  }
  return { operation: payload.op, expiresAt: payload.exp };
}

module.exports = { issue, verify, fingerprint, DEFAULT_TTL_SECONDS };
