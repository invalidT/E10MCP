'use strict';

/**
 * E9 应用授权登录。
 *
 * E9（e-cology 9）没有面向第三方的 OAuth2 授权页，因此由本网关提供「E9 应用授权登录页」：
 *   1) 用户输入 OA 账号密码（与 E9 登录页一致的凭据）；
 *   2) 网关直接调用 E9 的登录校验接口 POST /api/hrm/login/checkLogin 验证，并保留登录会话 Cookie；
 *   3) 用 appid + 应用公钥 RSA 签名换业务令牌（/api/ec/dev/auth/applytoken）；
 *   4) 通过人员查询接口把登录账号解析成 userid（一个账号可能命中多条人员记录 → 交给上层选择）。
 *
 * 说明：E9 的登录校验接口属于系统内置接口，不在开放平台接口汇总里；
 * 若目标环境未开放（404/405），调用方应回退到「应用凭据 + userid」方式。
 */

const { E10Error } = require('../errors');
const { request, joinUrl } = require('../http');
const { E9Auth } = require('./e9auth');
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

function collectCookies(headers) {
  try {
    const list = typeof headers?.getSetCookie === 'function' ? headers.getSetCookie() : [];
    if (list && list.length) {
      return list
        .map((c) => String(c).split(';')[0].trim())
        .filter(Boolean)
        .join('; ');
    }
  } catch {
    /* ignore */
  }
  const raw = headers?.get?.('set-cookie');
  if (!raw) return '';
  return String(raw)
    .split(/,(?=[^;]+?=)/)
    .map((c) => c.split(';')[0].trim())
    .filter(Boolean)
    .join('; ');
}

class E9Login {
  constructor(profile) {
    this.profile = profile;
    this.name = profile.name;
  }

  get baseUrl() {
    return String(this.profile.baseUrl || '').replace(/\/+$/, '');
  }

  /** E9 登录校验：成功返回 { needsCaptcha?, cookie, body } */
  async checkLogin({ account, password, loginType = '1' }) {
    const url = joinUrl(this.baseUrl, '/api/hrm/login/checkLogin');
    const res = await request({
      method: 'POST',
      url,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      form: { loginid: account, password, logintype: loginType, nodeId: '1' },
      timeout: 20000,
    });

    if (res.status === 404 || res.status === 405) {
      throw new E10Error('auth', 'e9_login_unsupported', '该 E9 环境未开放账号登录校验接口', {
        hint: '改用应用凭据方式：e10 config set --appid ... --spk @公钥文件 后执行 e10 auth login --system e9',
        status: res.status,
      });
    }

    const body = res.json || {};
    const status = body.status ?? body.code;
    const passed = status === 1 || status === '1' || status === true || status === 200 || status === '200' || String(body.errcode) === '0';
    const cookie = collectCookies(res.headers);
    if (!passed) {
      const info = str(pick(body, 'info', 'msg', 'message', 'errmsg')) || res.text.slice(0, 160);
      throw new E10Error('auth', 'account_invalid', `E9 登录失败：${info || '账号或密码不正确'}`, {
        hint: '确认 OA 账号密码；若开启验证码/域认证，需要先在 OA 关闭或使用应用凭据方式登录',
        status: res.status,
      });
    }
    return { cookie, body, userId: str(pick(body, 'userid', 'userId', 'id')) };
  }

  /** 用登录会话 Cookie 查当前人员（E9 内置接口，尽力而为） */
  async userInfoByCookie(cookie) {
    if (!cookie) return null;
    for (const p of ['/api/hrm/user/getUserInfo', '/api/ec/dev/app/getUserInfo']) {
      try {
        const res = await request({ method: 'GET', url: joinUrl(this.baseUrl, p), headers: { Cookie: cookie }, timeout: 10000 });
        const body = res.json;
        if (body && (body.userid || body.userId || body.data)) {
          return body.data || body;
        }
      } catch {
        /* 尝试下一个 */
      }
    }
    return null;
  }

  /** 用业务令牌按账号检索人员（E9 人员查询），返回候选身份列表 */
  async searchByAccount(account) {
    const auth = new E9Auth(this.profile);
    const token = await auth.ensureToken();
    const query = async (params) => {
      const res = await request({
        method: 'POST',
        url: joinUrl(this.baseUrl, '/api/hrm/restful/queryEmployee'),
        headers: { ...(await auth.authHeaders()), 'Content-Type': 'application/json' },
        json: params,
      });
      return res.json;
    };

    const collect = (body) => {
      const rows =
        body?.data?.rows || body?.data?.list || body?.rows || body?.data?.records || (Array.isArray(body?.data) ? body.data : []);
      return (Array.isArray(rows) ? rows : []).map((row) =>
        normalizeIdentity(
          {
            userId: pick(row, 'id', 'userid', 'userId', 'resourceId'),
            name: pick(row, 'lastname', 'name', 'fullName'),
            account: pick(row, 'loginid', 'loginId', 'account') || account,
            dept: pick(row, 'departmentname', 'deptName', 'department'),
            jobNum: pick(row, 'workcode', 'jobNum'),
            mobile: pick(row, 'mobile', 'phone'),
            email: pick(row, 'email'),
          },
          { source: 'e9-login', account },
        ),
      );
    };

    // 依次尝试：登录名精确匹配 → 工号/手机/邮箱模糊匹配
    const attempts = [
      { loginId: account, pageNo: 1, pageSize: 20 },
      { keyword: account, pageNo: 1, pageSize: 20 },
      { loginid: account, current: 1, pageSize: 20 },
    ];
    for (const params of attempts) {
      try {
        const body = await query(params);
        const list = collect(body).filter(Boolean);
        if (list.length) return { list, token };
      } catch {
        /* 继续下一个参数形态 */
      }
    }
    return { list: [], token };
  }

  /**
   * 账号密码登录，产出身份候选列表。
   * @returns {{cookie:string, identities:object[], accessToken?:string}}
   */
  async identitiesFromAccount({ account, password }) {
    const login = await this.checkLogin({ account, password });
    const list = [];

    const fromSession = await this.userInfoByCookie(login.cookie);
    const sessionIdentity = normalizeIdentity(
      {
        userId: pick(fromSession, 'userid', 'userId', 'id') || login.userId,
        name: pick(fromSession, 'lastname', 'name', 'userName'),
        account,
        dept: pick(fromSession, 'departmentname', 'deptName', 'department'),
        jobNum: pick(fromSession, 'workcode', 'jobNum'),
        mobile: pick(fromSession, 'mobile'),
        email: pick(fromSession, 'email'),
      },
      { source: 'e9-login', account },
    );
    if (sessionIdentity) list.push(sessionIdentity);

    // 会话里没有 userid 时，用业务令牌反查人员档案（可能命中多个 → 交给用户选择）
    if (!list.length) {
      const { list: searched } = await this.searchByAccount(account);
      list.push(...searched);
    }

    if (!list.length) {
      throw new E10Error('auth', 'identity_missing', 'E9 登录成功，但未能解析出人员 userid', {
        hint: '确认 appid 与人员查询接口权限；也可直接指定：e10 auth login --system e9 --userid <人员ID>',
      });
    }
    return { cookie: login.cookie, identities: list };
  }
}

module.exports = { E9Login };
