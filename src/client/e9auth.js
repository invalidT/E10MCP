'use strict';

/**
 * E9（泛微 e-cology 9）开放平台认证。
 *
 * E9 与 E10 的令牌体系不同：E9 用 appid + RSA 签名换取 token，业务接口用 header(token + userid) 鉴权。
 *
 *   1) secret = Base64( RSA_PKCS1( appid + " " + timestamp, spk公钥 ) )
 *   2) POST {base}/api/ec/dev/auth/applytoken，参数 appid / time(或 timestamp) / secret
 *   3) 返回 { status:true, token:"...", secrettoken:"..." }
 *   4) 业务调用携带 header：token、userid
 *
 * 说明：
 *   - spk 公钥来自 E9 后台「系统管理 → 集成中心 → 开放平台 → 注册应用」，不同环境不同，必须由用户提供；
 *   - 部分版本要求时间戳参数名为 timestamp，可用 e9.timeParam 配置；
 *   - token 默认按 25 分钟缓存，可在配置里用 e9.tokenTtl 秒数覆盖。
 */

const { E10Error } = require('../errors');
const store = require('../config');
const { request, joinUrl } = require('../http');
const { rsaEncrypt } = require('../crypto');

class E9Auth {
  constructor(profile) {
    this.profile = profile;
    this.name = profile.name;
    this.e9 = profile.e9 || {};
  }

  get baseUrl() {
    return String(this.profile.baseUrl || '').replace(/\/+$/, '');
  }

  require_(field, message) {
    const v = this.e9[field] || this.profile[field];
    if (!v) {
      throw new E10Error('config', `missing_e9_${field}`, message, {
        hint: 'E9 环境执行：e10 config init --system e9 --base-url <OA地址> --appid <appid> --spk <公钥> --userid <人员ID>',
      });
    }
    return v;
  }

  /** 申请 E9 token */
  async applyToken() {
    const appid = this.require_('appid', '缺少 E9 应用 appid');
    const spk = this.require_('spk', '缺少 E9 应用公钥（appsecret / spk），该公钥由 E9 后台注册应用时生成');
    const time = String(Date.now());
    const timeParam = this.e9.timeParam || 'time';
    const secret = rsaEncrypt(`${appid} ${time}`, spk);

    const url = joinUrl(this.baseUrl, '/api/ec/dev/auth/applytoken');
    const body = { appid, [timeParam]: time, secret };
    const res = await request({
      method: 'POST',
      url,
      headers: { appid, [timeParam]: time, secret },
      form: body,
    });

    const data = res.json || {};
    const okFlag = data.status === true || data.status === 'true' || String(data.code) === '0';
    const token = data.token || data.data?.token || data.accessToken;

    if (!okFlag || !token) {
      throw new E10Error('auth', 'e9_applytoken_failed', `E9 换取 token 失败：${data.msg || data.message || res.text.slice(0, 200) || '无返回内容'}`, {
        status: res.status,
        hint: '常见原因：appid/公钥不匹配、服务器 IP 未加入白名单、时间戳与服务器偏差过大。',
      });
    }

    const ttl = Number(this.e9.tokenTtl || data.expiresIn || data.expires_in || 1500);
    const tokenPayload = {
      accessToken: token,
      secretToken: data.secrettoken || data.secretToken,
      expiresAt: Date.now() + ttl * 1000,
      tokenType: 'e9',
      baseUrl: this.baseUrl,
      profile: this.name,
    };
    store.patchToken(this.name, tokenPayload);
    return tokenPayload;
  }

  async ensureToken({ force = false } = {}) {
    const cached = store.loadToken(this.name);
    if (!force && store.tokenValid(cached, 120)) return cached;
    return this.applyToken();
  }

  /** E9 业务接口鉴权 header */
  async authHeaders() {
    const token = await this.ensureToken();
    const userid = this.resolveUserId();
    const appid = this.e9.appid || this.profile.e9?.appid;
    const headers = { token: token.accessToken, userid: String(userid) };
    if (appid) headers.appid = String(appid);
    return headers;
  }

  /**
   * 操作人 userid：配置里的固定值优先，其次用会话里选定的身份。
   * 多身份未选择时抛 ambiguous_identity，提示用户先选身份。
   */
  resolveUserId() {
    const direct = this.e9.userId || this.profile.userId;
    if (direct) return direct;
    const { resolveIdentity } = require('./identity');
    const identity = resolveIdentity(store.loadToken(this.name), {
      as: this.profile.as || process.env.E10_AS,
    });
    if (identity?.userId) return identity.userId;
    throw new E10Error('auth', 'identity_missing', '缺少 E9 操作人 userid（业务接口按人鉴权）', {
      hint: '执行 e10 auth login 完成应用授权登录，或用 --as <userid> 指定操作人',
    });
  }

  async authParams() {
    return {};
  }
}

module.exports = { E9Auth };
