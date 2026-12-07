'use strict';

/**
 * E10（e-cology 10 / eteams 开放平台）认证。
 *
 * 支持文档中的四种认证方式：
 *   oauth2  —— 默认。取 code 再换令牌（2 小时）
 *   noauth  —— 无认证令牌（长期有效，需在开放平台配置 IP 白名单）
 *   basic   —— access_name + access_pwd + corpid（+ secret_key 签名）
 *   normal  —— 同 basic，但密码按 MD5/SHA1 加密后传输
 *
 * oauth2 有两种协议（profile.oauthProtocol）：
 *   open   —— 泛微开放平台（默认，保持兼容）：/oauth2/authorize + /oauth2/access_token
 *              （app_key/app_secret → accessToken，响应 errcode/accessToken）
 *   native —— E10 集成中心「认证协议管理」原生 OAuth2：
 *              /papi/sso/oauth2.0/authorize + /papi/sso/oauth2.0/accessToken
 *              （client_id/client_secret → access_token，响应 code/access_token；令牌为 TGT-xxx 不透明串）
 *              授权码模式无 refresh_token；用户信息走 /papi/sso/oauth2.0/profile
 *
 * 令牌缓存与刷新策略：提前 60 秒视为过期；refresh_token 失效则回退到 code 换令牌。
 */

const { E10Error } = require('../errors');
const store = require('../config');
const { request, joinUrl } = require('../http');
const { md5, sha1 } = require('../crypto');

class E10Auth {
  constructor(profile) {
    this.profile = profile;
    this.name = profile.name;
  }

  get mode() {
    return this.profile.authMode || 'oauth2';
  }

  get baseUrl() {
    return String(this.profile.baseUrl || '').replace(/\/+$/, '');
  }

  /** 协议：native（E10 集成中心原生 OAuth2）或 open（泛微开放平台，默认） */
  get protocol() {
    return String(this.profile.oauthProtocol || 'open').toLowerCase() === 'native' ? 'native' : 'open';
  }

  require_(field, message) {
    if (!this.profile[field]) {
      throw new E10Error('config', `missing_${field.toLowerCase()}`, message, {
        hint: '执行 `e10 config set` 补齐配置，或重新执行 `e10 auth login`',
      });
    }
    return this.profile[field];
  }

  /* --------------------------- code / token --------------------------- */

  async fetchCode(state = '') {
    if (this.protocol === 'native') {
      // E10 集成中心原生授权码模式的 /authorize 是浏览器登录页（未登录会停在登录页），
      // 服务端直接 GET 拿不到 code，必须由浏览器完成授权后回调带 code。
      throw new E10Error('auth', 'native_browser_required', '原生 OAuth2 授权码必须由浏览器授权获取', {
        hint: '请使用 e10 auth login（浏览器授权页），不要在服务端直接取 code；' +
          '如需服务端直连，可改用 password 模式（grant_type=password）并配置用户名密码。',
      });
    }
    const corpid = this.require_('corpid', '缺少 corpid（开放平台开发者资料中的企业 ID）');
    const url = joinUrl(this.baseUrl, '/oauth2/authorize', {
      corpid,
      response_type: 'code',
      state: state || 'e10-mcp',
    });
    const res = await request({ method: 'GET', url });
    const body = res.json || {};
    if (body.errcode !== undefined && String(body.errcode) !== '0') {
      throw new E10Error('auth', 'code_failed', `获取 code 失败：${body.errmsg || res.text.slice(0, 200)}（errcode=${body.errcode}）`, {
        errcode: String(body.errcode),
        hint: '检查 corpid 是否正确、应用是否已发布；部分私有化环境需要先登录开放平台后台。',
      });
    }
    if (!body.code) {
      throw new E10Error('auth', 'code_missing', '开放平台未返回 code，检查应用类型是否为通用型应用 / OAuth2 认证方式');
    }
    return body.code;
  }

  async exchangeToken(code, { redirectUri } = {}) {
    const appKey = this.require_('appKey', '缺少 client_id / app_key（E10 认证应用管理中该应用的应用标识）');
    const appSecret = this.require_('appSecret', '缺少 client_secret / app_secret');

    if (this.protocol === 'native') {
      // E10 集成中心原生：/papi/sso/oauth2.0/accessToken
      // grant_type=authorization_code&client_id&client_secret&code&redirect_uri
      const url = joinUrl(this.baseUrl, '/papi/sso/oauth2.0/accessToken');
      const form = {
        grant_type: 'authorization_code',
        client_id: appKey,
        client_secret: appSecret,
        code,
      };
      if (redirectUri) form.redirect_uri = redirectUri;
      const res = await request({ method: 'POST', url, form });
      const body = res.json || {};
      const token = body.access_token || body.accessToken || body.acessToken;
      if (String(body.code) !== '0' || String(body.msg || '').toUpperCase() === 'FAIL' || !token) {
        throw new E10Error('auth', 'token_failed', `换取 access_token 失败：${body.msg || res.text.slice(0, 200)}（code=${body.code}）`, {
          errcode: String(body.code),
          hint: 'code 只能使用一次；client_id/client_secret 需与 E10 认证应用一致；' +
            'redirect_uri 必须与授权请求一致且已在应用回调白名单注册（未注册会返回 1005）。',
        });
      }
      return this.persistToken({
        accessToken: token,
        // 授权码模式不返回 refresh_token；有则保留（password 模式才有）
        refreshToken: body.refresh_token || body.refreshToken,
        expire: body.expire || body.expires_in,
      });
    }

    // 泛微开放平台（原协议）
    const url = joinUrl(this.baseUrl, '/oauth2/access_token');
    const res = await request({
      method: 'POST',
      url,
      form: { app_key: appKey, app_secret: appSecret, grant_type: 'authorization_code', code },
    });
    const body = res.json || {};
    if (String(body.errcode) !== '0' || !body.accessToken) {
      throw new E10Error('auth', 'token_failed', `换取 access_token 失败：${body.errmsg || res.text.slice(0, 200)}（errcode=${body.errcode}）`, {
        errcode: String(body.errcode),
        hint: 'code 只能使用一次且 10 分钟有效；app_key/app_secret 需与应用一致。',
      });
    }
    return this.persistToken(body);
  }

  async refresh() {
    const current = store.loadToken(this.name);
    const refreshToken = current?.refreshToken;
    if (!refreshToken) {
      return this.fullAuthorize({ reason: 'no_refresh_token' });
    }
    if (this.protocol === 'native') {
      // E10 集成中心原生：同一个 accessToken 端点，grant_type=refresh_token
      const appKey = this.require_('appKey', '缺少 client_id / app_key');
      const appSecret = this.require_('appSecret', '缺少 client_secret / app_secret');
      const url = joinUrl(this.baseUrl, '/papi/sso/oauth2.0/accessToken');
      const res = await request({
        method: 'POST',
        url,
        form: {
          grant_type: 'refresh_token',
          client_id: appKey,
          client_secret: appSecret,
          refresh_token: refreshToken,
        },
      });
      const body = res.json || {};
      const token = body.access_token || body.accessToken || body.acessToken;
      if (String(body.code) !== '0' || !token) {
        return this.fullAuthorize({ reason: `refresh_failed:${body.code}` });
      }
      return this.persistToken({
        accessToken: token,
        refreshToken: body.refresh_token || refreshToken,
        expire: body.expire || body.expires_in,
      });
    }
    const url = joinUrl(this.baseUrl, '/oauth2/refresh_token');
    const res = await request({
      method: 'POST',
      url,
      headers: { 'Content-Type': 'application/json' },
      json: { grant_type: 'refresh_token', refresh_token: refreshToken },
    });
    const body = res.json || {};
    if (String(body.errcode) !== '0' || !body.accessToken) {
      // refresh_token 失效（24 小时）→ 回到 code 换令牌
      return this.fullAuthorize({ reason: `refresh_failed:${body.errcode}` });
    }
    return this.persistToken(body);
  }

  persistToken(body) {
    const token = {
      accessToken: body.accessToken || body.acessToken || body.access_token,
      refreshToken: body.refreshToken || body.refresh_token,
      expiresAt: Date.now() + Number(body.expires_in || body.expire || 7200) * 1000,
      tokenType: 'oauth2',
      protocol: this.protocol,
      baseUrl: this.baseUrl,
      profile: this.name,
    };
    // 用 patchToken 而非 saveToken：刷新令牌时保留会话里的身份与登录信息
    store.patchToken(this.name, token);
    return token;
  }

  /**
   * E10 集成中心原生 OAuth2 的 password 模式（服务端直连，无需浏览器）。
   * 需要 profile 里配置 username / password（E10 人员账号与密码）。
   */
  async passwordToken() {
    const appKey = this.require_('appKey', '缺少 client_id / app_key');
    const appSecret = this.require_('appSecret', '缺少 client_secret / app_secret');
    const username = this.require_('username', 'password 模式缺少 username（E10 人员账号）');
    const password = this.require_('password', 'password 模式缺少 password（E10 人员密码）');
    const url = joinUrl(this.baseUrl, '/papi/sso/oauth2.0/accessToken');
    const res = await request({
      method: 'POST',
      url,
      form: {
        grant_type: 'password',
        client_id: appKey,
        client_secret: appSecret,
        username,
        password,
        redirect_uri: this.profile.redirectUri || '',
      },
    });
    const body = res.json || {};
    const token = body.access_token || body.accessToken || body.acessToken;
    if (String(body.code) !== '0' || !token) {
      throw new E10Error('auth', 'token_failed', `password 模式换取令牌失败：${body.msg || res.text.slice(0, 200)}（code=${body.code}）`, {
        errcode: String(body.code),
        hint: '确认 username/password 是 E10 人员账号密码，client_id/client_secret 与认证应用一致。',
      });
    }
    return this.persistToken({
      accessToken: token,
      refreshToken: body.refresh_token || body.refreshToken,
      expire: body.expire || body.expires_in,
    });
  }

  /** 完整授权：取 code -> 换 token */
  async fullAuthorize({ reason } = {}) {
    if (this.protocol === 'native' && this.profile.username && this.profile.password) {
      // 原生协议 + 已配账号密码：走 password 模式服务端直连
      const token = await this.passwordToken();
      if (reason) token.reason = reason;
      return token;
    }
    const code = await this.fetchCode();
    const token = await this.exchangeToken(code);
    if (reason) token.reason = reason;
    return token;
  }

  /** 获取可用令牌（自动刷新/重新授权） */
  async ensureToken({ force = false } = {}) {
    if (this.mode !== 'oauth2') return null;
    const cached = store.loadToken(this.name);
    if (!force && store.tokenValid(cached)) return cached;
    if (cached && cached.refreshToken && !force) {
      return this.refresh();
    }
    return this.fullAuthorize();
  }

  /* --------------------------- 认证参数注入 --------------------------- */

  /** 认证参数（query / form 形式，文档小写下划线命名） */
  async authParams() {
    if (this.mode === 'oauth2') {
      const token = await this.ensureToken();
      return { access_token: token.accessToken };
    }
    if (this.mode === 'noauth') {
      const token = this.profile.accessToken;
      if (!token) {
        throw new E10Error('config', 'missing_accesstoken', '无认证方式需要在配置里提供永久 access_token', {
          hint: '开放平台创建「无认证」应用时生成的令牌，仅创建者可查看；同时需配置 IP 白名单。',
        });
      }
      return { access_token: token };
    }
    if (this.mode === 'basic' || this.mode === 'normal') {
      const name = this.require_('accessName', '缺少 access_name（创建 Basic/普通认证应用时指定的用户名）');
      const pwd = this.require_('accessPwd', '缺少 access_pwd');
      const corpid = this.require_('corpid', '缺少 corpid');
      let password = String(pwd);
      if (this.mode === 'normal') {
        const hash = (this.profile.pwdHash || 'md5').toLowerCase();
        password = hash === 'sha1' ? sha1(pwd) : md5(pwd);
      }
      const params = { access_name: name, access_pwd: password, corpid };
      if (this.profile.secretKey) params.secret_key = this.profile.secretKey;
      return params;
    }
    throw new E10Error('config', 'unknown_auth_mode', `未知的认证方式：${this.mode}（可选 oauth2 / noauth / basic / normal）`);
  }

  /** 认证参数转 header 形式（文档：access_token -> accessToken） */
  static toHeaders(params) {
    const map = {
      access_token: 'accessToken',
      access_name: 'accessName',
      access_pwd: 'accessPwd',
      secret_key: 'secretKey',
      corpid: 'corpid',
    };
    const headers = {};
    for (const [k, v] of Object.entries(params || {})) {
      if (map[k]) headers[map[k]] = String(v);
    }
    return headers;
  }
}

module.exports = { E10Auth };
