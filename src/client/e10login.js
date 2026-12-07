'use strict';

/**
 * E10 应用授权登录（面向"人"的登录，区别于 E10Auth 的"应用凭据"认证）。
 *
 * 两条路径：
 *   A. 浏览器授权页（首选）：把浏览器直接送到 OA 自己的 /oauth2/authorize 授权页，
 *      用户在 OA 侧登录并确认授权 → 回调带 code → 换 access_token。
 *   B. 账号密码登录（回退）：OA 未开放浏览器授权页时，用文档里的三个接口组合完成：
 *        POST /api/basicserver/v1/logincheck/checkAccount  账号密码校验（返回 employeeId 等）
 *        POST /oauth2/get_logintoken                       按账号换本系统令牌 etLoginToken
 *        POST /oauth2/getUserInfo                          按 etLoginToken 查人员
 *     再用 POST /api/basicserver/v1/login/findAccount      取该人员绑定的多个账号（登录名/工号/手机/邮箱）。
 *
 * 多账号：一个人员可绑定多个登录账号；一个账号也可能对应多个人员档案，
 * 因此登录结果统一产出「身份候选列表」交给上层做选择。
 */

const { E10Error } = require('../errors');
const { request, joinUrl } = require('../http');
const { E10Auth } = require('./e10auth');
const { normalizeIdentity } = require('./identity');

function str(v) {
  return v === undefined || v === null ? '' : String(v).trim();
}

function pick(obj, ...keys) {
  for (const k of keys) {
    const v = obj?.[k];
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return undefined;
}

class E10Login {
  constructor(profile) {
    this.profile = profile;
    this.name = profile.name;
  }

  get baseUrl() {
    return String(this.profile.baseUrl || '').replace(/\/+$/, '');
  }

  get auth() {
    return new E10Auth(this.profile);
  }

  /* --------------------------- A. 浏览器授权页 --------------------------- */

  /** E10 集成中心原生 OAuth2（认证协议管理）还是泛微开放平台 */
  get protocol() {
    return String(this.profile.oauthProtocol || 'open').toLowerCase() === 'native' ? 'native' : 'open';
  }

  /** OA 自己的应用授权页地址（浏览器打开后由 OA 完成登录与授权） */
  buildAuthorizeUrl({ redirectUri, state = 'e10-mcp' }) {
    if (this.protocol === 'native') {
      // E10 集成中心：/papi/sso/oauth2.0/authorize?client_id=...&response_type=code&redirect_uri=...&state=...
      const clientId = str(this.profile.appKey || this.profile.clientId);
      if (!clientId) {
        throw new E10Error('config', 'missing_client_id', '缺少 client_id（E10 认证应用管理中该应用的应用标识）', {
          hint: '执行 e10 config set --app-key <client_id>，或执行 e10 auth login 在授权页补录',
        });
      }
      return joinUrl(this.baseUrl, '/papi/sso/oauth2.0/authorize', {
        client_id: clientId,
        response_type: 'code',
        redirect_uri: redirectUri,
        state,
      });
    }
    const corpid = str(this.profile.corpid);
    if (!corpid) {
      throw new E10Error('config', 'missing_corpid', '缺少 corpid，无法发起 OA 授权页', {
        hint: '执行 e10 config set --corpid <企业ID>，或在开放平台开发者资料中查看 corpid',
      });
    }
    return joinUrl(this.baseUrl, '/oauth2/authorize', {
      corpid,
      response_type: 'code',
      redirect_uri: redirectUri,
      state,
    });
  }

  /**
   * 探测该环境是否支持"浏览器授权页"。
   * 支持：GET 授权页返回 HTML（登录页/授权页）或 302。
   * 不支持：直接返回 JSON（code 由服务端签发，浏览器打开只会看到一段 JSON）。
   */
  async probeAuthorizePage({ redirectUri, state = 'e10-mcp' }) {
    const url = this.buildAuthorizeUrl({ redirectUri, state });
    try {
      const res = await request({ method: 'GET', url, timeout: 8000 });
      if (res.json && (res.json.code || res.json.errcode !== undefined)) {
        return { mode: 'account', reason: 'OA 未提供浏览器授权页，授权地址直接返回 JSON' };
      }
      const type = res.headers?.get?.('content-type') || '';
      if (res.status >= 300 && res.status < 400) return { mode: 'browser', url };
      if (type.includes('html')) return { mode: 'browser', url };
      return { mode: 'account', reason: `OA 授权地址返回 ${res.status} ${type || '未知类型'}` };
    } catch (e) {
      return { mode: 'account', reason: `无法访问 OA 授权地址：${e.message}` };
    }
  }

  /* --------------------------- B. 账号密码登录 --------------------------- */

  /** 应用级 access_token（用于调用 checkAccount 等需要 access_token 的接口） */
  async appToken() {
    if ((this.profile.authMode || 'oauth2') !== 'oauth2') {
      throw new E10Error('config', 'app_token_unavailable', '账号密码登录需要 OAuth2 应用的 app_key / app_secret', {
        hint: '在开放平台创建「OAuth2 认证」应用，并执行 e10 config set --app-key ... --app-secret ...',
      });
    }
    const token = await this.auth.ensureToken();
    return token.accessToken;
  }

  async postJson(apiPath, body) {
    const res = await request({
      method: 'POST',
      url: joinUrl(this.baseUrl, apiPath),
      headers: { 'Content-Type': 'application/json' },
      json: body,
    });
    return res;
  }

  /** 账号密码校验：{ code:200, status:true, data:{ employeeId, userId, tenantKey, checkResult } } */
  async checkAccount({ account, password }) {
    const accessToken = await this.appToken();
    const res = await this.postJson('/api/basicserver/v1/logincheck/checkAccount', {
      access_token: accessToken,
      param1: account,
      param2: password,
    });
    const body = res.json || {};
    const data = body.data || {};
    const passed = String(pick(data, 'checkResult') ?? body.status) === 'true' || body.status === true;
    if (!passed) {
      throw new E10Error('auth', 'account_invalid', '账号或密码不正确', {
        hint: body.msg || body.message || '请确认账号密码；若账号来自域认证，需使用 OA 登录账号',
        status: res.status,
      });
    }
    return {
      ok: true,
      accountId: str(pick(data, 'userId', 'accountId')),
      employeeId: str(pick(data, 'employeeId', 'empid')),
      tenantKey: str(pick(data, 'tenantKey')),
      account: str(pick(data, 'account')) || account,
      raw: body,
    };
  }

  /** 按账号换本系统令牌（etLoginToken） */
  async loginToken({ account, authType = 'account' }) {
    const appKey = str(this.profile.appKey);
    const appSecret = str(this.profile.appSecret);
    if (!appKey || !appSecret) {
      throw new E10Error('config', 'missing_app_credentials', '缺少 app_key / app_secret，无法换取本系统令牌', {
        hint: '执行 e10 config set --app-key ... --app-secret ...',
      });
    }
    const res = await this.postJson('/oauth2/get_logintoken', {
      app_key: appKey,
      app_security: appSecret,
      account,
      authType,
    });
    const body = res.json || {};
    const token = str(pick(body, 'etLoginToken', 'eteams_token', 'token', 'loginToken'));
    if (String(body.errcode ?? '0') !== '0' || !token) {
      throw new E10Error('auth', 'login_token_failed', `换取本系统令牌失败：${body.errmsg || res.text.slice(0, 160)}`, {
        errcode: body.errcode !== undefined ? String(body.errcode) : undefined,
        hint: '确认账号存在且已在 OA 中启用；app_key/app_secret 需与应用一致',
      });
    }
    return token;
  }

  /** 按本系统令牌查人员（免登第三方接口） */
  async userInfo(loginToken) {
    const res = await this.postJson('/oauth2/getUserInfo', { eteams_token: loginToken });
    const body = res.json || {};
    const data = body.data || body.userInfo || body;
    if (String(body.errcode ?? '0') !== '0') return null;
    return data;
  }

  /** 人员绑定的多个账号（登录名 / 工号 / 手机 / 邮箱） */
  async findAccount({ userId }) {
    const accessToken = await this.appToken();
    const res = await this.postJson('/api/basicserver/v1/login/findAccount', {
      access_token: accessToken,
      userid: userId,
    });
    const body = res.json || {};
    const data = body.data || {};
    if (body.status === false && !data.account) return null;
    return {
      loginName: str(pick(data, 'loginName')),
      jobNum: str(pick(data, 'jobNum')),
      account: str(pick(data, 'account')),
      mobile: str(pick(data, 'mobile')),
      email: str(pick(data, 'email')),
    };
  }

  /** 按账号检索人员（可能命中多条 → 多身份） */
  async queryEmployeeByAccount(accessToken, account) {
    const res = await this.postJson('/api/hrm/restful/queryEmployee', {
      access_token: accessToken,
      account,
      needAccountInfo: true,
      pageSize: 50,
      current: 1,
    });
    const body = res.json || {};
    const data = body.data || {};
    const rows = data.rows || data.list || data.records || (Array.isArray(data) ? data : []);
    return (Array.isArray(rows) ? rows : []).map((row) =>
      normalizeIdentity(
        {
          userId: pick(row, 'id', 'userid', 'userId', 'employeeId'),
          name: pick(row, 'username', 'lastname', 'name', 'fullName'),
          account: pick(row, 'account', 'loginName', 'loginid') || account,
          dept: pick(row, 'departmentname', 'deptName', 'department'),
          jobNum: pick(row, 'workcode', 'jobNum'),
          mobile: pick(row, 'mobile', 'phone'),
          email: pick(row, 'email'),
        },
        { source: 'oauth2', account },
      ),
    ).filter(Boolean);
  }

  /**
   * 浏览器授权拿到 access_token 后，反查「当前登录的是谁」。
   * 依次尝试：免登用户接口 → 人员接口 → 按账号检索（可能多命中）。
   */
  /**
   * E10 集成中心原生：GET /papi/sso/oauth2.0/profile?access_token=...
   * 响应 { id, attributes: { username, job_num, mobile, ... } }
   */
  async nativeProfile(accessToken) {
    const res = await request({
      method: 'GET',
      url: joinUrl(this.baseUrl, '/papi/sso/oauth2.0/profile', { access_token: accessToken }),
      timeout: 10000,
    });
    const body = res.json || {};
    if (String(body.code) !== '0' && String(body.msg || '').toUpperCase() === 'FAIL') return null;
    const attrs = body.attributes || {};
    return {
      userId: str(pick(body, 'id', 'userId', 'userid')),
      name: str(pick(attrs, 'username', 'name', 'userName')),
      account: str(pick(attrs, 'account', 'loginid', 'loginId')) || '',
      jobNum: str(pick(attrs, 'job_num', 'jobNum', 'workcode')),
      mobile: str(pick(attrs, 'mobile', 'phone')),
      email: str(pick(attrs, 'email')),
      dept: str(pick(attrs, 'departmentname', 'deptName', 'department', 'dept')),
      raw: body,
    };
  }

  async whoami(accessToken, { account } = {}) {
    const candidates = [];

    // E10 原生 OAuth2：直接走 /papi/sso/oauth2.0/profile，不走开放平台接口
    if (this.protocol === 'native') {
      try {
        const info = await this.nativeProfile(accessToken);
        const one = info && normalizeIdentity(
          { ...info, account: info.account || account },
          { source: 'oauth2-native', account: info.account || account },
        );
        if (one) candidates.push(one);
      } catch {
        /* 交由下方统一处理 */
      }
      return candidates;
    }

    try {
      const info = await this.userInfo(accessToken);
      const one = normalizeIdentity(
        {
          userId: pick(info, 'userId', 'userid', 'employeeId', 'id'),
          name: pick(info, 'name', 'userName', 'employeeName'),
          account: pick(info, 'account', 'loginName') || account,
          dept: pick(info, 'deptName', 'department', 'dept'),
          mobile: pick(info, 'mobile', 'phone'),
          email: pick(info, 'email'),
        },
        { source: 'oauth2', account },
      );
      if (one) candidates.push(one);
    } catch {
      /* 继续尝试下一种方式 */
    }

    if (!candidates.length) {
      try {
        const res = await request({
          method: 'GET',
          url: joinUrl(this.baseUrl, '/api/hrm/user/getUserInfo', { access_token: accessToken }),
          timeout: 10000,
        });
        const data = res.json?.data || res.json;
        const one = normalizeIdentity(
          {
            userId: pick(data, 'userid', 'userId', 'id'),
            name: pick(data, 'lastname', 'name', 'userName'),
            account: pick(data, 'loginid', 'account', 'loginName') || account,
            dept: pick(data, 'departmentname', 'deptName', 'department'),
            jobNum: pick(data, 'workcode', 'jobNum'),
            mobile: pick(data, 'mobile'),
            email: pick(data, 'email'),
          },
          { source: 'oauth2', account },
        );
        if (one) candidates.push(one);
      } catch {
        /* 继续 */
      }
    }

    if (!candidates.length && account) {
      try {
        candidates.push(...(await this.queryEmployeeByAccount(accessToken, account)));
      } catch {
        /* 忽略 */
      }
    }

    for (const item of candidates) {
      try {
        const accounts = await this.findAccount({ userId: item.userId });
        if (accounts) item.accounts = accounts;
      } catch {
        /* 忽略 */
      }
    }
    return candidates;
  }

  /**
   * 账号密码登录，产出身份候选列表。
   * 校验密码 → 换本系统令牌 → 查人员 → 补全该人员的其他账号。
   */
  async identitiesFromAccount({ account, password }) {
    const checked = await this.checkAccount({ account, password });
    const candidates = [];

    // 主身份：checkAccount 返回的 employeeId 就是人员 ID
    if (checked.employeeId) {
      candidates.push(
        normalizeIdentity(
          { userId: checked.employeeId, account: checked.account, name: '', dept: '' },
          { source: 'account', account: checked.account },
        ),
      );
    }

    // 用 etLoginToken 补全姓名 / 部门等信息
    let loginToken = null;
    try {
      loginToken = await this.loginToken({ account: checked.account || account });
      const info = await this.userInfo(loginToken);
      const enriched = normalizeIdentity(
        {
          userId: pick(info, 'userId', 'userid', 'employeeId', 'id'),
          name: pick(info, 'name', 'userName', 'employeeName'),
          account: pick(info, 'account', 'loginName') || checked.account,
          dept: pick(info, 'deptName', 'department', 'dept'),
          mobile: pick(info, 'mobile', 'phone'),
          email: pick(info, 'email'),
        },
        { source: 'account', account: checked.account },
      );
      if (enriched) {
        const idx = candidates.findIndex((x) => x.userId === enriched.userId);
        if (idx >= 0) candidates[idx] = { ...candidates[idx], ...enriched };
        else candidates.push(enriched);
      }
    } catch {
      /* etLoginToken 仅用于补全信息，失败不影响登录 */
    }

    // 补全该人员的其他登录账号（一个人可能绑定登录名 + 工号 + 手机 + 邮箱）
    for (const item of candidates) {
      try {
        const accounts = await this.findAccount({ userId: item.userId });
        if (accounts) item.accounts = accounts;
      } catch {
        /* 忽略 */
      }
    }

    const list = candidates.filter(Boolean);
    if (!list.length) {
      throw new E10Error('auth', 'identity_missing', '登录成功但未解析到人员信息', {
        hint: 'checkAccount 未返回 employeeId，请在开放平台确认该应用已开通基础服务接口权限',
        raw: checked.raw,
      });
    }
    return { accessToken: loginToken, identities: list, account: checked.account };
  }
}

module.exports = { E10Login };
