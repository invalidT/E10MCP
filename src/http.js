'use strict';

/**
 * HTTP 客户端（基于 Node 18+ 内置 fetch，无第三方依赖）。
 * 统一处理：超时、query 拼装、JSON/form/multipart、响应解析与错误归一。
 */

const { E10Error } = require('./errors');

const DEFAULT_TIMEOUT = Number(process.env.E10_TIMEOUT_MS || 30000);

function buildQuery(query) {
  const usp = new URLSearchParams();
  for (const [k, v] of Object.entries(query || {})) {
    if (v === undefined || v === null || v === '') continue;
    if (Array.isArray(v)) {
      for (const item of v) usp.append(k, typeof item === 'object' ? JSON.stringify(item) : String(item));
    } else if (typeof v === 'object') {
      usp.append(k, JSON.stringify(v));
    } else {
      usp.append(k, String(v));
    }
  }
  return usp.toString();
}

function joinUrl(baseUrl, apiPath, query) {
  const base = String(baseUrl || '').replace(/\/+$/, '');
  const p = String(apiPath || '').startsWith('/') ? apiPath : `/${apiPath}`;
  const qs = buildQuery(query);
  return `${base}${p}${qs ? `?${qs}` : ''}`;
}

/**
 * @param {object} opts
 * @param {string} opts.method
 * @param {string} opts.url 完整 URL（可含 query）
 * @param {object} [opts.headers]
 * @param {object} [opts.json] JSON body
 * @param {object} [opts.form] x-www-form-urlencoded body
 * @param {FormData} [opts.formData] multipart
 * @param {string|Buffer} [opts.body] 原始 body
 * @param {number} [opts.timeout]
 * @param {boolean} [opts.retryOnNetworkError]
 */
async function request(opts) {
  const {
    method = 'GET',
    url,
    headers = {},
    json,
    form,
    formData,
    body,
    timeout = DEFAULT_TIMEOUT,
    retryOnNetworkError = method === 'GET',
  } = opts;

  const finalHeaders = { Accept: 'application/json', ...headers };
  let payload;

  if (json !== undefined) {
    finalHeaders['Content-Type'] = finalHeaders['Content-Type'] || 'application/json; charset=utf-8';
    payload = JSON.stringify(json);
  } else if (form !== undefined) {
    finalHeaders['Content-Type'] = finalHeaders['Content-Type'] || 'application/x-www-form-urlencoded';
    payload = new URLSearchParams(
      Object.entries(form).reduce((acc, [k, v]) => {
        if (v !== undefined && v !== null) acc[k] = typeof v === 'object' ? JSON.stringify(v) : String(v);
        return acc;
      }, {}),
    ).toString();
  } else if (formData !== undefined) {
    payload = formData;
  } else if (body !== undefined) {
    payload = body;
  }

  const attempt = async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const res = await fetch(url, {
        method,
        headers: finalHeaders,
        body: payload,
        signal: controller.signal,
        redirect: 'follow',
      });
      const text = await res.text();
      let parsed;
      try {
        parsed = text ? JSON.parse(text) : undefined;
      } catch {
        parsed = undefined;
      }
      return { status: res.status, ok: res.ok, headers: res.headers, text, json: parsed, url };
    } finally {
      clearTimeout(timer);
    }
  };

  const isNetworkErr = (err) => {
    const code = err?.cause?.code || err?.code || '';
    return (
      err?.name === 'AbortError' ||
      ['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', 'EAI_AGAIN', 'ECONNRESET', 'CERT_HAS_EXPIRED', 'DEPTH_ZERO_SELF_SIGNED_CERT'].includes(
        code,
      )
    );
  };

  try {
    return await attempt();
  } catch (err) {
    if (retryOnNetworkError) {
      try {
        return await attempt();
      } catch (err2) {
        if (isNetworkErr(err2)) throw networkError(url, err2);
        throw err2;
      }
    }
    if (isNetworkErr(err)) throw networkError(url, err);
    throw err;
  }
}

function networkError(url, err) {
  const code = err?.cause?.code || err?.code || err?.name || 'UNKNOWN';
  let hint = '检查 OA 地址、网络连通性、证书是否受信任。';
  if (code === 'ECONNREFUSED') hint = '目标端口未监听，检查地址与端口是否正确。';
  if (code === 'ENOTFOUND') hint = '域名无法解析，检查 baseUrl 是否写错。';
  if (code === 'AbortError' || code === 'ETIMEDOUT') hint = '请求超时，可调大 E10_TIMEOUT_MS 后重试。';
  if (/CERT|SELF_SIGNED/.test(String(code))) hint = 'HTTPS 证书不可信；内网自签证书可设置 NODE_EXTRA_CA_CERTS 指向 CA 证书。';
  return new E10Error('network', String(code).toLowerCase(), `请求失败：${url}（${err.message}）`, {
    code,
    hint,
    retryable: true,
  });
}

module.exports = { request, buildQuery, joinUrl, DEFAULT_TIMEOUT };
