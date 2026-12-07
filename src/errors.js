'use strict';

/**
 * 统一错误模型。
 * 错误类型直接决定 CLI 退出码与 skills 里的处置策略（是否重试、是否重新授权）。
 */

const EXIT_CODES = {
  usage: 2,
  config: 3,
  auth: 4,
  api: 5,
  network: 6,
  unknown: 1,
};

class E10Error extends Error {
  /**
   * @param {string} type 错误大类：usage | config | auth | api | network | unknown
   * @param {string} subtype 细分：not_logged_in | session_expired | token_invalid | ...
   * @param {string} message 面向用户的中文说明
   * @param {object} [extra] 附加信息（errcode、hint、候选列表等）
   */
  constructor(type, subtype, message, extra = {}) {
    super(message);
    this.name = 'E10Error';
    this.type = type;
    this.subtype = subtype;
    this.extra = extra;
    this.retryable = Boolean(extra.retryable);
  }

  get exitCode() {
    return EXIT_CODES[this.type] || EXIT_CODES.unknown;
  }

  toJSON() {
    return {
      ok: false,
      error: {
        type: this.type,
        subtype: this.subtype,
        message: this.message,
        retryable: this.retryable,
        ...this.extra,
      },
    };
  }
}

/** 开放平台 errcode -> 语义化错误（仅收录会影响流程走向的关键码） */
const ERRCODE_MAP = {
  '-3': ['auth', 'app_key_invalid', 'app_key 或 app_secret 无效'],
  '-4': ['auth', 'corpid_invalid', 'corpId 无效'],
  '-2': ['api', 'token_expired', '接口调用超过上限或令牌失效'],
  '100003': ['usage', 'corpid_required', 'corpId 不能为空'],
  '100007': ['auth', 'corpid_invalid', 'corpId 无效'],
  '100008': ['auth', 'app_not_published', 'app_key 无效或应用未发布'],
  '200001': ['usage', 'app_key_required', 'app_key 不能为空'],
  '200002': ['usage', 'credentials_required', 'app_key 和 app_secret 不能为空'],
  '200003': ['usage', 'code_required', 'code 不能为空'],
  '200004': ['auth', 'code_invalid', 'code 无效（10 分钟内有效且只能用一次）'],
  '200005': ['auth', 'credentials_invalid', 'app_key 或 app_secret 无效'],
  '200006': ['auth', 'app_not_published', '应用未发布或 grant_type 错误'],
  '200007': ['auth', 'token_invalid', '无效的 access_token'],
  '200008': ['auth', 'token_missing', 'access_token 为空'],
  '300001': ['auth', 'refresh_token_expired', 'refresh_token 无效或已过期，需要重新授权'],
  '400001': ['auth', 'ip_not_allowed', '应用白名单 IP 不正确'],
  '900001': ['api', 'rate_limited', '每秒请求并发数达上限'],
  '900002': ['api', 'quota_exceeded', '免费调用次数已用完'],
  '900003': ['api', 'quota_exceeded', '今日调用次数已用完'],
};

function apiError(errcode, errmsg, context) {
  const key = String(errcode);
  const mapped = ERRCODE_MAP[key];
  if (mapped) {
    const [type, subtype, friendly] = mapped;
    return new E10Error(type, subtype, `${friendly}（errcode=${key}${errmsg ? `，${errmsg}` : ''}）`, {
      errcode: key,
      errmsg,
      hint: context,
    });
  }
  return new E10Error('api', 'openapi_error', errmsg || `开放平台返回错误 errcode=${key}`, {
    errcode: key,
    errmsg,
    hint: context,
  });
}

module.exports = { E10Error, EXIT_CODES, apiError };
