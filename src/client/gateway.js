'use strict';

/**
 * 授权网关的 HTTP 调用封装（CLI 侧使用）。
 */

const { E10Error } = require('../errors');
const { request } = require('../http');

const DEFAULT_GATEWAY = process.env.E10_GATEWAY || 'http://127.0.0.1:17680';

async function health(base) {
  try {
    const res = await request({ method: 'GET', url: `${base}/healthz`, timeout: 2000 });
    return res.json?.ok === true ? res.json : null;
  } catch {
    return null;
  }
}

async function postJson(base, apiPath, body) {
  const res = await request({
    method: 'POST',
    url: `${base}${apiPath}`,
    headers: { 'Content-Type': 'application/json' },
    json: body,
    timeout: 60000,
  });
  if (!res.json) {
    throw new E10Error('network', 'gateway_bad_response', `授权网关返回非 JSON（HTTP ${res.status}）`);
  }
  if (res.json.ok === false) {
    throw new E10Error(
      'auth',
      res.json.error?.subtype || 'gateway_error',
      res.json.error?.message || '授权网关处理失败',
      { ...res.json.error },
    );
  }
  return res.json;
}

async function getJson(base, apiPath) {
  const res = await request({ method: 'GET', url: `${base}${apiPath}`, timeout: 15000 });
  if (!res.json) throw new E10Error('network', 'gateway_bad_response', `授权网关返回非 JSON（HTTP ${res.status}）`);
  return res.json;
}

/** 用网关签发的 code 换取网关令牌 + OA 令牌 + profile */
function exchangeCode(base, { code, redirectUri, clientId = 'e10-cli' }) {
  return postJson(base, '/oauth/token', {
    grant_type: 'authorization_code',
    code,
    client_id: clientId,
    redirect_uri: redirectUri,
  });
}

module.exports = { DEFAULT_GATEWAY, health, postJson, getJson, exchangeCode };
