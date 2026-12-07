'use strict';

/**
 * 身份（人员账号）模型。
 *
 * 背景：泛微 OA 里「登录账号」与「人员档案」并不是一对一关系——
 *   1) 一个人员可以绑定多个登录账号（登录名 / 工号 / 手机号 / 邮箱，见 findAccount）；
 *   2) 一个登录账号在集团多分部场景下也可能对应多个人员档案（见 checkAccount 的 employeeId）。
 * 因此会话里保存「身份候选列表 + 当前激活身份」，调用需要 userid 的接口时再解析。
 *
 * 身份对象：
 *   {
 *     userId:   '6815921151939072232',  // 人员 ID，业务接口的 userid
 *     name:     '张三',
 *     account:  'zhangsan',             // 登录账号
 *     dept:     '研发部',
 *     jobNum:   'A001',
 *     mobile:   '13800000000',
 *     email:    'zhangsan@example.com',
 *     source:   'oauth2' | 'account' | 'e9-login' | 'manual',
 *     loginAt:  '2026-12-01T...'
 *   }
 */

const { E10Error } = require('../errors');

function str(v) {
  return v === undefined || v === null ? '' : String(v).trim();
}

/** 把各种来源的人员信息归一化为身份对象 */
function normalizeIdentity(raw, { source = 'oauth2', account = '' } = {}) {
  if (!raw) return null;
  const userId = str(raw.userId ?? raw.userid ?? raw.employeeId ?? raw.id ?? raw.id_);
  if (!userId) return null;
  return {
    userId,
    name: str(raw.name ?? raw.userName ?? raw.employeeName ?? raw.fullName ?? '') || undefined,
    account: str(raw.account ?? raw.loginName ?? raw.loginId ?? account) || undefined,
    dept: str(raw.dept ?? raw.department ?? raw.deptName ?? raw.departmentName ?? '') || undefined,
    jobNum: str(raw.jobNum ?? raw.jobNumber ?? raw.workCode ?? '') || undefined,
    mobile: str(raw.mobile ?? raw.phone ?? '') || undefined,
    email: str(raw.email ?? '') || undefined,
    source,
    loginAt: new Date().toISOString(),
  };
}

/** 合并身份列表：userId 相同则视为同一身份，用新数据覆盖旧数据 */
function mergeIdentities(list, incoming) {
  const out = Array.isArray(list) ? list.filter(Boolean).slice() : [];
  for (const item of [].concat(incoming || [])) {
    if (!item || !item.userId) continue;
    const idx = out.findIndex((x) => x.userId === item.userId);
    if (idx >= 0) out[idx] = { ...out[idx], ...item };
    else out.push(item);
  }
  return out;
}

function readIdentities(token) {
  const list = Array.isArray(token?.identities) ? token.identities.filter((x) => x && x.userId) : [];
  if (list.length) return list;
  // 兼容旧数据：只有 userId / userName 时视为单一身份
  const legacy = str(token?.userId);
  if (!legacy) return [];
  return [{ userId: legacy, name: str(token.userName) || undefined, source: 'legacy', loginAt: token.savedAt }];
}

/** 当前激活身份：显式 activeUserId 优先，其次列表唯一项 */
function activeIdentity(token) {
  const list = readIdentities(token);
  if (!list.length) return null;
  const activeId = str(token?.activeUserId ?? token?.userId);
  if (activeId) {
    const hit = list.find((x) => x.userId === activeId);
    if (hit) return hit;
  }
  return list.length === 1 ? list[0] : null;
}

/** 按 userId / account / name / 1 基序号 匹配身份 */
function matchIdentity(list, key) {
  const k = str(key);
  if (!k) return null;
  const byId = list.find((x) => x.userId === k);
  if (byId) return byId;
  const lower = k.toLowerCase();
  const byAccount = list.find((x) => str(x.account).toLowerCase() === lower);
  if (byAccount) return byAccount;
  const byName = list.find((x) => str(x.name) === k);
  if (byName) return byName;
  const byJob = list.find((x) => str(x.jobNum).toLowerCase() === lower);
  if (byJob) return byJob;
  const idx = Number(k);
  if (Number.isInteger(idx) && idx >= 1 && idx <= list.length) return list[idx - 1];
  return null;
}

function describe(identity) {
  if (!identity) return '';
  const bits = [];
  if (identity.name) bits.push(identity.name);
  if (identity.dept) bits.push(identity.dept);
  if (identity.jobNum) bits.push(`工号 ${identity.jobNum}`);
  if (identity.account) bits.push(`账号 ${identity.account}`);
  return `${bits.join(' · ') || identity.userId}（userid ${identity.userId}）`;
}

function candidatesText(list) {
  return list
    .map((x, i) => `  ${i + 1}. ${describe(x)}`)
    .join('\n');
}

/**
 * 解析本次调用使用哪个身份。
 *
 * @param {object} token   会话（tokens/<profile>.json）
 * @param {object} [opts]
 * @param {string} [opts.as]       显式指定：userid / 账号 / 姓名 / 序号
 * @param {string} [opts.fallback] profile 上配置的默认 userid
 * @returns {object|null} 身份；无任何身份时返回 null
 * @throws {E10Error} ambiguous_identity 多身份且未指定
 */
function resolveIdentity(token, { as, fallback } = {}) {
  const list = readIdentities(token);
  const explicit = str(as);

  if (explicit) {
    const hit = matchIdentity(list, explicit);
    if (hit) return hit;
    // 列表里没有但调用方明确给了 userid：按临时身份处理（例如批量代操作）
    if (/^\d+$/.test(explicit)) {
      return { userId: explicit, source: 'explicit', loginAt: new Date().toISOString() };
    }
    if (list.length) {
      throw new E10Error('auth', 'identity_not_found', `未找到身份「${explicit}」`, {
        hint: `当前会话可选身份：\n${candidatesText(list)}\n执行 e10 auth identity use <序号或账号> 切换`,
        candidates: list,
      });
    }
    throw new E10Error('auth', 'identity_not_found', `未找到身份「${explicit}」`, {
      hint: '当前还没有可用身份，先执行 e10 auth login 完成应用授权登录',
    });
  }

  // 会话里已选定的身份优先（最近一次登录 / 选择的结果）
  const active = activeIdentity(token);
  if (active) return active;

  const pinned = str(fallback);
  if (pinned) {
    const hit = matchIdentity(list, pinned);
    if (hit) return hit;
    if (/^\d+$/.test(pinned)) {
      return { userId: pinned, source: 'profile', loginAt: new Date().toISOString() };
    }
  }

  if (list.length > 1) {
    throw new E10Error('auth', 'ambiguous_identity', '当前登录账号关联多个身份，请先选择要使用的人员', {
      hint:
        `候选身份：\n${candidatesText(list)}\n` +
        '选择方式：e10 auth identity use <序号|账号|userid>，或单次调用时加 --as <账号|userid>',
      candidates: list,
    });
  }
  return null;
}

/** 会话摘要，供 CLI / 网关返回（脱敏） */
function summarizeSession(token) {
  if (!token) return { loggedIn: false };
  const list = readIdentities(token);
  const active = activeIdentity(token);
  return {
    loggedIn: Boolean(str(token.accessToken)),
    method: token.session?.method || token.tokenType || undefined,
    account: token.session?.account || undefined,
    loginAt: token.session?.loginAt || token.savedAt || undefined,
    expiresAt: token.expiresAt || undefined,
    activeUserId: active?.userId || str(token.userId) || undefined,
    activeName: active?.name || undefined,
    identities: list,
    ambiguous: !active && list.length > 1,
  };
}

module.exports = {
  normalizeIdentity,
  mergeIdentities,
  readIdentities,
  activeIdentity,
  matchIdentity,
  describe,
  candidatesText,
  resolveIdentity,
  summarizeSession,
};
