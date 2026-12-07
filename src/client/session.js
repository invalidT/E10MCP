'use strict';

/**
 * 会话落库与查询（CLI 与授权网关共用）。
 *
 * 会话 = 业务令牌 + 登录方式 + 身份候选列表 + 当前身份，统一存放在 tokens/<profile>.json：
 *   {
 *     accessToken, refreshToken, expiresAt, tokenType, baseUrl, profile,
 *     session:    { method, account, loginAt, cookie },
 *     identities: [{ userId, name, account, dept, jobNum, ... }],
 *     activeUserId, userId
 *   }
 */

const store = require('../config');
const { summarizeSession, readIdentities } = require('./identity');

/**
 * @param {string} profileName
 * @param {object} data
 * @param {string} data.accessToken
 * @param {string} [data.refreshToken]
 * @param {number} [data.expiresIn]   秒
 * @param {number} [data.expiresAt]   毫秒时间戳（优先）
 * @param {string} data.method        oauth2-browser | account | e9-login | e9-appid
 * @param {string} [data.account]     OA 登录账号
 * @param {string} [data.cookie]      E9 登录会话 Cookie
 * @param {object[]} [data.identities] 身份候选
 * @param {string} [data.activeUserId] 指定当前身份（多身份未指定则不写，触发调用侧提示选择）
 */
function persistSession(profileName, data) {
  const profile = store.getProfile(profileName);
  const identities = (data.identities || []).filter((x) => x && x.userId);
  const activeUserId = data.activeUserId || (identities.length === 1 ? identities[0].userId : '');
  const token = {
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    expiresAt: data.expiresAt || Date.now() + Number(data.expiresIn || 7200) * 1000,
    tokenType: (profile.system || 'e10') === 'e9' ? 'e9' : 'oauth2',
    baseUrl: profile.baseUrl,
    profile: profileName,
    session: {
      method: data.method,
      account: data.account || '',
      loginAt: new Date().toISOString(),
      cookie: data.cookie || undefined,
    },
    identities,
  };
  if (activeUserId) {
    token.activeUserId = activeUserId;
    token.userId = activeUserId;
  }
  store.saveToken(profileName, token);
  return token;
}

/** 会话摘要（供 CLI / 网关接口返回） */
function sessionPayload(profileName) {
  const name = store.resolveProfileName(profileName);
  const profile = store.hasProfile(name) ? store.getProfile(name) : null;
  const token = store.loadToken(name);
  const summary = summarizeSession(token);
  return {
    ok: true,
    profile: name,
    system: profile?.system,
    baseUrl: profile?.baseUrl,
    session: { ...summary, system: profile?.system, baseUrl: profile?.baseUrl },
    identities: summary.identities || [],
  };
}

/** 切换当前身份（userid / 账号 / 姓名 / 序号） */
function useIdentity(profileName, key) {
  const name = store.resolveProfileName(profileName);
  const token = store.loadToken(name);
  if (!token) return { ok: false, reason: 'no_session' };
  const { matchIdentity } = require('./identity');
  const list = readIdentities(token);
  const hit = matchIdentity(list, key);
  if (!hit) return { ok: false, reason: 'not_found', identities: list };
  store.patchToken(name, { activeUserId: hit.userId, userId: hit.userId });
  return { ok: true, identity: hit, identities: list };
}

module.exports = { persistSession, sessionPayload, useIdentity };
