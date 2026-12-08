'use strict';

/**
 * e10 portal —— 门户会话通道（普通用户可用，无需 app 凭据）
 *
 * 与 `e10 api`（开放平台，需 corpid/app_key/access_token）不同：
 * portal 走浏览器登录态 ETEAMSID，直接调用新版 E10 的 /api/* 门户接口。
 * 适用场景：普通用户发起流程、查待办、以及任何"前端自己调"的内部接口。
 *
 * 会话来源（优先级）：--eteamsid > ~/.e10-mcp/envpack/<profile>.session.json > profile.eteamsid
 * 红线：eteamsid 绝不回显、不写入日志。
 */

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { E10Error } = require('../errors');
const { flagStr, flagBool, flagInt } = require('../args');
const store = require('../config');
const { json, out } = require('../output');

function homeDir() {
  const home = process.env.E10_MCP_HOME
    ? path.resolve(process.env.E10_MCP_HOME)
    : path.join(os.homedir(), '.e10-mcp');
  if (!fs.existsSync(home)) fs.mkdirSync(home, { recursive: true, mode: 0o700 });
  return home;
}

function sessionFile(profile) {
  return path.join(homeDir(), 'envpack', `${profile || 'default'}.session.json`);
}

function getEteamsid(profileName, profile, flags) {
  let v = flagStr(flags, 'eteamsid') || profile.eteamsid || '';
  if (!v) {
    const f = sessionFile(profileName);
    if (fs.existsSync(f)) {
      try { v = JSON.parse(fs.readFileSync(f, 'utf8')).eteamsid || ''; } catch (e) { /* ignore */ }
    }
  }
  return v;
}

/** 构造门户接口必填 header（实测缺 ebbusinessid 会 400） */
function portalHeaders(eteamsid, flags) {
  const h = {
    'content-type': 'application/json;charset=UTF-8',
    accept: 'application/json, text/plain, */*',
    langtype: flagStr(flags, 'lang', 'zh_CN'),
    timezoneoffset: flagStr(flags, 'tz', '-480'),
  };
  if (eteamsid) h.eteamsid = eteamsid;
  const ebb = flagStr(flags, 'ebbusinessid');
  if (ebb) h.ebbusinessid = ebb;
  // 允许追加自定义 header：--header k=v（可多次）
  const hs = flags.header;
  const list = Array.isArray(hs) ? hs : hs ? [hs] : [];
  for (const item of list) {
    const i = String(item).indexOf('=');
    if (i > 0) h[item.slice(0, i)] = item.slice(i + 1);
  }
  return h;
}

/**
 * portal call <path> [--method POST] [--body '<json>'] [--ebbusinessid <id>]
 * 直接调用门户接口，返回结构化响应。
 */
async function call(positional, flags) {
  const profileName = flagStr(flags, 'profile');
  const profile = store.getProfile(profileName) || {};
  const apiPath = positional[0];
  if (!apiPath) throw new E10Error('usage', 'portal_path_required', '用法：e10 portal call /api/... [--method POST] [--body <json>]');
  const baseUrl = String(profile.baseUrl || '').replace(/\/+$/, '');
  if (!baseUrl) throw new E10Error('config', 'baseurl_missing', 'profile 缺少 baseUrl');

  const eteamsid = getEteamsid(profileName, profile, flags);
  if (!eteamsid) {
    throw new E10Error('auth', 'portal_session_missing', '缺少门户会话 ETEAMSID。请先在浏览器登录，再用 envpack set-session 保存，或传 --eteamsid');
  }
  const method = String(flagStr(flags, 'method', 'GET')).toUpperCase();
  const bodyStr = flagStr(flags, 'body');
  let bodyObj;
  if (bodyStr) {
    try { bodyObj = JSON.parse(bodyStr); } catch (e) {
      throw new E10Error('usage', 'portal_body_invalid', `--body 不是合法 JSON：${e.message}`);
    }
  }

  const headers = portalHeaders(eteamsid, flags);
  let rsp;
  try {
    rsp = await fetch(`${baseUrl}${apiPath}`, {
      method,
      headers,
      body: bodyObj ? JSON.stringify(bodyObj) : undefined,
      credentials: 'include',
      signal: AbortSignal.timeout(flagInt(flags, 'timeout', 30000)),
    });
  } catch (e) {
    throw new E10Error('network', 'portal_call_failed', `门户请求失败：${e.message}`);
  }
  let data;
  const text = await rsp.text();
  try { data = JSON.parse(text); } catch { data = { raw: text.slice(0, 2000) }; }

  const result = {
    ok: rsp.ok,
    status: rsp.status,
    path: apiPath,
    method,
    data,
  };
  if (flags && flags.__quiet) { flags.__result = result; return result; }
  json(result);
  return result;
}

/** 创建流程：门户会话通道的专用封装（预览/执行两段式） */
async function createWorkflow(positional, flags) {
  const workflowId = flagStr(flags, 'workflow-id') || positional[0];
  const userid = flagStr(flags, 'userid');
  if (!workflowId) throw new E10Error('usage', 'workflow_id_required', '请提供 --workflow-id <流程ID>');
  if (!userid) throw new E10Error('usage', 'userid_required', '请提供 --userid <操作人ID>（普通用户的 userid）');
  const requestname = flagStr(flags, 'request-name') || flagStr(flags, 'title') || '';

  const body = {
    userid,
    workflowId: String(workflowId),
    requestname,
    isnextflow: flagInt(flags, 'next', 0),
    requestlevel: flagInt(flags, 'level', 0),
  };

  if (!flagBool(flags, 'yes')) {
    // 预览模式：不发送请求
    const result = {
      ok: true,
      preview: true,
      action: 'workflow.createViaPortal',
      workflowId: String(workflowId),
      userid,
      requestname,
      note: '确认后加 --yes 执行真实创建（写操作不可撤销）',
      request: { path: '/api/workflow/core/paService/v1/doCreateRequest', method: 'POST', body },
    };
    if (flags && flags.__quiet) { flags.__result = result; return result; }
    json(result);
    return result;
  }

  // 真实创建：需要 eteamsid + ebbusinessid（workflowId）
  const flags2 = { ...flags, method: 'POST', body: JSON.stringify(body), ebbusinessid: String(workflowId), __quiet: flags.__quiet };
  return call(['/api/workflow/core/paService/v1/doCreateRequest'], flags2);
}

async function run(positional, flags) {
  const sub = positional[0];
  if (sub === 'call') return call(positional.slice(1), flags);
  if (sub === 'create-workflow') return createWorkflow(positional.slice(1), flags);
  throw new E10Error('usage', 'unknown_subcommand', `未知子命令：portal ${sub}（可用：call / create-workflow）`);
}

module.exports = { run, call, createWorkflow, getEteamsid, portalHeaders };
