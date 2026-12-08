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

/**
 * 创建流程（官方模式）：预览时必须明确告知下一步，绝不静默建空壳。
 * action: preview | draft | submit
 */
async function createWorkflow(positional, flags) {
  const workflowId = flagStr(flags, 'workflow-id') || positional[0];
  const userid = flagStr(flags, 'userid');
  if (!workflowId) throw new E10Error('usage', 'workflow_id_required', '请提供 --workflow-id <流程ID>');
  if (!userid) throw new E10Error('usage', 'userid_required', '请提供 --userid <操作人ID>（普通用户的 userid）');
  const requestname = flagStr(flags, 'request-name') || flagStr(flags, 'title') || '';
  const action = flagStr(flags, 'action', 'preview'); // preview | draft | submit
  const formData = flagStr(flags, 'form-data');

  const body = {
    userid,
    workflowId: String(workflowId),
    requestname,
    isnextflow: flagInt(flags, 'next', 0),
    requestlevel: flagInt(flags, 'level', 0),
  };
  if (formData) {
    try { body.formData = JSON.parse(formData); } catch (e) {
      throw new E10Error('usage', 'formdata_invalid', `--form-data 不是合法 JSON：${e.message}`);
    }
  }

  if (action === 'preview' || !flagBool(flags, 'yes')) {
    const result = {
      ok: true, preview: true, status: 'PREVIEW_ONLY',
      action: 'workflow.createViaPortal', workflowId: String(workflowId), userid, requestname,
      request: { path: '/api/workflow/core/paService/v1/doCreateRequest', method: 'POST', body },
      nextSteps: [
        '1) 先提供表单字段内容（--form-data \'{"字段id":"值"}\'），确认标题与发起人',
        '2) 加 --yes 执行：action=draft 存草稿，或 action=submit 直接提交审批',
        '3) 若先建草稿（isnextflow=0），需再用 portal submit-workflow --request-id <ID> 补内容并流转',
      ],
      warning: '未完成表单填写与提交前，流程只是停在发起节点的空壳草稿，不会进入审批',
    };
    if (flags && flags.__quiet) { flags.__result = result; return result; }
    json(result);
    return result;
  }

  const flags2 = { ...flags, method: 'POST', body: JSON.stringify(body), ebbusinessid: String(workflowId), __quiet: true };
  const result = await call(['/api/workflow/core/paService/v1/doCreateRequest'], flags2);
  const reqId = result && result.data && result.data.message && result.data.message.requestId;
  if (reqId) {
    result.status = action === 'submit' ? 'CREATED_SUBMITTED' : 'CREATED_DRAFT';
    result.requestId = reqId;
    result.nextStep = action === 'submit'
      ? '已提交审批。无需再操作。'
      : `仅创建了草稿（停在发起节点）。下一步：执行 e10 portal submit-workflow --request-id ${reqId} --userid ${userid} --form-data '<json>' 补内容并提交流转。`;
  }
  if (!flags.__quiet) { json(result); }
  return result;
}

/**
 * 提交流程（补表单内容并流转）：portal submit-workflow
 */
async function submitWorkflow(positional, flags) {
  const requestId = flagStr(flags, 'request-id') || positional[0];
  const userid = flagStr(flags, 'userid');
  if (!requestId) throw new E10Error('usage', 'request_id_required', '请提供 --request-id <流程实例ID>');
  if (!userid) throw new E10Error('usage', 'userid_required', '请提供 --userid <操作人ID>');

  const body = {
    userid, requestId: String(requestId),
    remark: flagStr(flags, 'remark', ''),
    otherParams: { src: 'submit' },
  };
  const formData = flagStr(flags, 'form-data');
  if (formData) {
    try { body.formdata = JSON.parse(formData); } catch (e) {
      throw new E10Error('usage', 'formdata_invalid', `--form-data 不是合法 JSON：${e.message}`);
    }
  }

  if (!flagBool(flags, 'yes')) {
    const result = {
      ok: true, preview: true, status: 'PREVIEW_ONLY',
      action: 'workflow.submitViaPortal', requestId, userid,
      request: { path: '/api/workflow/core/paService/v1/submitRequest', method: 'POST', body },
      nextSteps: ['确认表单内容无误后加 --yes 真实提交，流程将流转到下一节点'],
      warning: '提交会流转流程，不可撤销',
    };
    if (flags && flags.__quiet) { flags.__result = result; return result; }
    json(result);
    return result;
  }

  // 强制 quiet：由 submitWorkflow 统一解析后输出，避免 call() 先打印未解析的原始结果
  const flags2 = { ...flags, method: 'POST', body: JSON.stringify(body), ebbusinessid: String(requestId), __quiet: true };
  const result = await call(['/api/workflow/core/paService/v1/submitRequest'], flags2);

  // 必填校验失败（errcode 1200306）：解析出缺失字段，明确提示用户补内容
  const msg = result && result.data && result.data.message || {};
  if (String(msg.errcode) === '1200306') {
    const missing = [];
    const re = /【([^】]+)】/g;
    let m;
    while ((m = re.exec(String(msg.errmsg || ''))) !== null) missing.push(m[1]);
    result.status = 'NEEDS_INPUT';
    result.missingFields = missing;
    result.message = `表单必填未通过，还需补充：${missing.join('、')}。请提供这些字段的值后重试（--form-data）。`;
    result.nextStep = `用 --form-data '{"字段id":"值"}' 补齐 ${missing.join('、')} 后，重新执行 submit-workflow --yes`;
    result.noWorkflowCreated = false;
    result.note = '流程仍停在发起节点，未流转；可继续补内容提交';
    if (!flags.__quiet) { json(result); }
    return result;
  }

  if (String(msg.errcode) === '0') {
    result.status = 'SUBMITTED';
    result.nextStep = '已提交，流程流转到下一节点。';
  } else {
    result.status = 'REJECTED';
    result.message = String(msg.errmsg || JSON.stringify(msg)).slice(0, 300);
  }
  if (!flags.__quiet) { json(result); }
  return result;
}

async function run(positional, flags) {
  const sub = positional[0];
  if (sub === 'call') return call(positional.slice(1), flags);
  if (sub === 'create-workflow') return createWorkflow(positional.slice(1), flags);
  if (sub === 'submit-workflow') return submitWorkflow(positional.slice(1), flags);
  throw new E10Error('usage', 'unknown_subcommand', `未知子命令：portal ${sub}（可用：call / create-workflow）`);
}

module.exports = { run, call, createWorkflow, submitWorkflow, getEteamsid, portalHeaders };
