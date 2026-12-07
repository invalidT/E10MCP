'use strict';

/**
 * 开放平台调用客户端：认证注入 + 参数加密 + 响应解析 + 令牌失效重试。
 * E10 与 E9 共用同一入口，差异全部收敛在各自的 Auth 实现里。
 */

const fs = require('node:fs');
const path = require('node:path');
const { E10Error, apiError } = require('../errors');
const { request, joinUrl, buildQuery } = require('../http');
const { encryptValue, decryptValue, aesEncrypt, rsaEncrypt } = require('../crypto');
const store = require('../config');
const { resolveIdentity } = require('./identity');
const { E10Auth } = require('./e10auth');
const { E9Auth } = require('./e9auth');

/** 认证参数名，禁止出现在业务入参里 */
const AUTH_PARAM_NAMES = new Set([
  'access_token',
  'accessName',
  'access_name',
  'accessPwd',
  'access_pwd',
  'secret_key',
  'secretKey',
  'corpid',
  'app_key',
  'app_secret',
]);

class OpenApiClient {
  constructor(profile) {
    this.profile = profile;
    this.system = (profile.system || 'e10').toLowerCase();
    this.auth = this.system === 'e9' ? new E9Auth(profile) : new E10Auth(profile);
    this._identity = undefined;
  }

  get baseUrl() {
    return String(this.profile.baseUrl || '').replace(/\/+$/, '');
  }

  /**
   * 本次调用使用的身份（操作人）。
   * 优先级：显式 --as > 会话里已选定的身份 > profile.userId；多身份未选时抛 ambiguous_identity。
   */
  resolveIdentity() {
    if (this._identity !== undefined) return this._identity;
    const token = store.loadToken(this.profile.name);
    this._identity = resolveIdentity(token, {
      as: this.profile.as || process.env.E10_AS,
      fallback: this.profile.userId,
    });
    return this._identity;
  }

  /** 把入参里误传的认证字段剔除，避免与 CLI 注入的认证冲突 */
  static stripAuth(input) {
    const out = {};
    for (const [k, v] of Object.entries(input || {})) {
      if (AUTH_PARAM_NAMES.has(k)) continue;
      out[k] = v;
    }
    return out;
  }

  /** 填充路径中的 {fileId} 这类占位参数 */
  static applyPathParams(apiPath, input) {
    const used = [];
    const resolved = String(apiPath).replace(/\{([^}]+)\}/g, (_, name) => {
      const v = input[name];
      if (v === undefined || v === null || v === '') {
        throw new E10Error('usage', 'path_param_missing', `缺少路径参数 ${name}`, {
          hint: `该接口路径为 ${apiPath}，需要在入参中提供 ${name}`,
        });
      }
      used.push(name);
      return encodeURIComponent(String(v));
    });
    for (const name of used) delete input[name];
    return resolved;
  }

  /** 按加密配置对业务参数加密（认证参数不参与） */
  encipherParams(params) {
    const enc = this.profile.encrypt;
    if (!enc || !enc.type || enc.type === 'none') return params;
    const out = {};
    for (const [k, v] of Object.entries(params)) {
      out[k] = encryptValue(v, enc);
    }
    return out;
  }

  encipherBody(body) {
    const enc = this.profile.encrypt;
    if (!enc || !enc.type || enc.type === 'none') return body;
    const text = JSON.stringify(body);
    return enc.type === 'aes'
      ? aesEncrypt(text, { key: enc.key, mode: enc.mode, iv: enc.iv })
      : rsaEncrypt(text, enc.publicKey);
  }

  tryDecryptResponse(res) {
    const enc = this.profile.encrypt;
    if (!enc || !enc.type || enc.type === 'none') return null;
    if (res.json) return null;
    try {
      const plain = decryptValue(res.text.trim(), enc);
      return JSON.parse(plain);
    } catch {
      return null;
    }
  }

  /**
   * 调用开放平台接口。
   * @param {object} op catalog 中的 operation
   * @param {object} rawInput 业务入参（不含认证参数）
   * @param {object} [opts]
   * @param {'query'|'header'} [opts.authIn] 认证参数放置位置
   * @param {object} [opts.extraQuery] 额外 query
   * @param {boolean} [opts.dryRun] 只打印请求，不发送
   * @param {boolean} [opts.raw] 返回完整响应
   */
  async call(op, rawInput = {}, opts = {}) {
    const { authIn = 'query', extraQuery = {}, dryRun = false, retryOnAuth = true } = opts;
    const input = OpenApiClient.stripAuth({ ...rawInput });
    // 多数接口把「操作人」作为业务参数 userid 传入：未显式指定时按会话身份注入
    if (
      (input.userid === undefined || input.userid === '') &&
      (op.params || []).some((p) => p.name === 'userid')
    ) {
      const identity = this.resolveIdentity();
      if (identity?.userId) input.userid = identity.userId;
    }
    const apiPath = OpenApiClient.applyPathParams(op.path, input);
    const method = (op.method || 'GET').toUpperCase();

    const authParams = await this.auth.authParams();
    const authHeaders = authIn === 'header' && this.system !== 'e9' ? E10Auth.toHeaders(authParams) : {};
    const e9Headers = this.system === 'e9' ? await this.auth.authHeaders() : {};

    let query = { ...extraQuery };
    let json;
    let form;

    if (authIn === 'query' || this.system === 'e9') Object.assign(query, authParams);

    if (method === 'GET') {
      Object.assign(query, this.encipherParams(input));
    } else if (op.formEncoded) {
      form = { ...authParams, ...this.encipherParams(input) };
    } else {
      json = { ...input };
      if (this.profile.encrypt?.type && this.profile.encrypt.type !== 'none') {
        json = this.encipherBody(json);
      }
    }

    const url = joinUrl(this.baseUrl, apiPath, query);
    const headers = { ...authHeaders, ...e9Headers };

    if (dryRun) {
      return {
        ok: true,
        dryRun: true,
        request: {
          method,
          url: maskUrl(url),
          headers: Object.keys(headers).length ? headers : undefined,
          body: form || (typeof json === 'string' ? '<encrypted>' : json),
        },
      };
    }

    const send = () =>
      request({
        method,
        url,
        headers,
        json: json === undefined ? undefined : json,
        form,
        retryOnNetworkError: method === 'GET',
      });

    let res = await send();
    let body = res.json || this.tryDecryptResponse(res) || null;

    // 令牌失效：强制换新令牌后重试一次（仅读操作与幂等调用安全）
    const authFailure = detectAuthFailure(body, res);
    if (authFailure && retryOnAuth && this.system === 'e10' && (this.profile.authMode || 'oauth2') === 'oauth2') {
      await this.auth.ensureToken({ force: true });
      const retryAuth = await this.auth.authParams();
      if (authIn === 'query') {
        for (const k of Object.keys(query)) if (k in authParams) delete query[k];
        Object.assign(query, retryAuth);
      }
      const retryUrl = joinUrl(this.baseUrl, apiPath, query);
      res = await request({ method, url: retryUrl, headers, json: json === undefined ? undefined : json, form });
      body = res.json || this.tryDecryptResponse(res) || null;
    }

    return this.normalize(op, res, body);
  }

  normalize(op, res, body) {
    if (res.status === 401 || res.status === 403) {
      throw new E10Error('auth', 'http_unauthorized', `开放平台拒绝访问（HTTP ${res.status}）`, {
        status: res.status,
        hint: '检查应用是否已发布、认证方式与访问方式是否匹配、IP 是否在白名单内。',
      });
    }
    if (!body) {
      const preview = (res.text || '').slice(0, 300);
      throw new E10Error('api', 'non_json_response', `接口返回非 JSON（HTTP ${res.status}）：${preview || '空响应'}`, {
        status: res.status,
        hint: '确认接口路径与请求方式是否正确；若开启了数据加密，检查密钥/公私钥配置。',
      });
    }

    const errcode = body.errcode ?? body.message?.errcode ?? body.code;
    if (errcode !== undefined && String(errcode) !== '0' && String(errcode) !== '200') {
      const errmsg = body.errmsg || body.message?.errmsg || body.msg || body.message;
      throw apiError(errcode, errmsg, `接口：${op.id}（${op.method} ${op.path}）`);
    }

    return {
      ok: true,
      status: res.status,
      operation: { id: op.id, title: op.title, method: op.method, path: op.path },
      data: body,
      message: body.message || (errcode !== undefined ? { errcode: String(errcode), errmsg: body.errmsg } : undefined),
    };
  }

  /** 文件下载（返回 Buffer，用于文档/附件接口） */
  async download(apiPath, query = {}, opts = {}) {
    const authParams = this.system === 'e9' ? {} : await this.auth.authParams();
    const headers = this.system === 'e9' ? await this.auth.authHeaders() : {};
    const url = joinUrl(this.baseUrl, apiPath, { ...authParams, ...query });
    const res = await fetch(url, { method: 'GET', headers: { ...headers, ...(opts.headers || {}) } });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new E10Error('api', 'download_failed', `下载失败（HTTP ${res.status}）：${text.slice(0, 200)}`, { status: res.status });
    }
    const buffer = Buffer.from(await res.arrayBuffer());
    const disposition = res.headers.get('content-disposition') || '';
    const match = disposition.match(/filename\*?=(?:UTF-8''|")?([^";]+)/i);
    const filename = match ? decodeURIComponent(match[1].replace(/"/g, '')) : path.basename(apiPath) || 'download.bin';
    return { buffer, filename, contentType: res.headers.get('content-type') || 'application/octet-stream' };
  }

  /** multipart 上传（用于文件上传接口） */
  async upload(apiPath, { file, fields = {}, fieldName = 'file' }) {
    if (!fs.existsSync(file)) {
      throw new E10Error('usage', 'file_not_found', `文件不存在：${file}`);
    }
    const stat = fs.statSync(file);
    const authParams = this.system === 'e9' ? {} : await this.auth.authParams();
    const headers = this.system === 'e9' ? await this.auth.authHeaders() : {};
    const form = new FormData();
    for (const [k, v] of Object.entries({ ...authParams, ...fields })) {
      if (v !== undefined && v !== null) form.append(k, String(v));
    }
    const buf = fs.readFileSync(file);
    form.append(fieldName, new Blob([buf]), path.basename(file));

    const url = joinUrl(this.baseUrl, apiPath);
    const res = await request({ method: 'POST', url, headers, formData: form, timeout: 120000 });
    const body = res.json;
    if (!body) {
      throw new E10Error('api', 'non_json_response', `上传返回非 JSON（HTTP ${res.status}）：${res.text.slice(0, 200)}`);
    }
    const errcode = body.errcode ?? body.message?.errcode ?? body.code;
    if (errcode !== undefined && String(errcode) !== '0') {
      throw apiError(errcode, body.errmsg || body.msg, '文件上传');
    }
    return { ok: true, size: stat.size, filename: path.basename(file), data: body };
  }
}

function detectAuthFailure(body, res) {
  if (res.status === 401) return true;
  if (!body) return false;
  const errcode = String(body.errcode ?? body.message?.errcode ?? '');
  return ['200007', '200008', '-2'].includes(errcode);
}

function maskUrl(url) {
  return url.replace(/(access_token|access_pwd|app_secret|secret)=([^&]+)/gi, '$1=***');
}

module.exports = { OpenApiClient, AUTH_PARAM_NAMES, maskUrl, buildQuery };
