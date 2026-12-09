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

/**
 * 一步到位发起流程（真机验证通过的链路）：
 *   1) loadBaseParam?isCreate=1 —— 服务端预建 requestId，并返回 authStr/authSignatureStr/fixedNodeId
 *   2) saveFormData(form/core) —— 存表单字段（dataDetails 格式，dataStatus=submit）
 *   3) flow/create —— 真正提交流转（status=true / SUCCESS_RELOAD_CURRENT_PAGE 即成功）
 *
 * 与早期 doCreateRequest + submitRequest 的区别：那条路会建"空壳草稿"且 submitRequest 只认门户会话的
 * 必填阻断、不真正流转；真机前端实际走的是本函数这条链路。
 *
 * --form-data 格式：JSON 字符串，字段 id → 值。
 *   文本/日期字段：  "<值>"
 *   浏览/选项字段：  { optionId: "<选项ID>", content: "<显示名>" }（如请假类型）
 */
async function applyWorkflow(positional, flags) {
  const previewOnly = !flagBool(flags, 'yes');
  // 预览不依赖 profile/baseUrl/会话，profile 读取放到真实执行分支之后
  let baseUrl = '';
  let profileName = '';
  let profile = {};

  const workflowId = flagStr(flags, 'workflow-id') || positional[0];
  const userid = flagStr(flags, 'userid');
  if (!workflowId) throw new E10Error('usage', 'workflow_id_required', '请提供 --workflow-id <流程ID>');
  if (!userid) throw new E10Error('usage', 'userid_required', '请提供 --userid <操作人ID>');
  const formId = flagStr(flags, 'form-id');
  const layoutId = flagStr(flags, 'layout-id');
  const multiLayoutId = flagStr(flags, 'multi-layout-id');
  const title = flagStr(flags, 'request-name') || flagStr(flags, 'title') || '';
  const remark = flagStr(flags, 'remark', '');

  let fieldMap = {};
  const fdRaw = flagStr(flags, 'form-data');
  if (fdRaw) {
    try { fieldMap = JSON.parse(fdRaw); } catch (e) {
      throw new E10Error('usage', 'formdata_invalid', `--form-data 不是合法 JSON：${e.message}`);
    }
  }

  if (previewOnly) {
    const result = {
      ok: true, preview: true, status: 'PREVIEW_ONLY', action: 'workflow.applyViaPortal',
      workflowId: String(workflowId), userid, title, fields: Object.keys(fieldMap),
      nextSteps: [
        '1) 用 --form-data \'{"<字段id>":"<值>"}\' 提供字段；浏览/选项字段用 {"optionId":"..","content":".."}',
        '2) 加 --yes 真实发起：预建→存字段→提交（不可撤销）',
        '3) 若缺 form-id/layout-id，可通过 --form-id/--layout-id 显式指定（默认请假申请已知值）',
      ],
      warning: '发起并提交会流转流程，不可撤销',
    };
    if (flags && flags.__quiet) { flags.__result = result; return result; }
    json(result);
    return result;
  }

  // 真实执行前才加载 profile 并校验连接条件
  profileName = flagStr(flags, 'profile');
  profile = store.getProfile(profileName) || {};
  baseUrl = String(profile.baseUrl || '').replace(/\/+$/, '');
  if (!baseUrl) throw new E10Error('config', 'baseurl_missing', 'profile 缺少 baseUrl');
  const eteamsid = getEteamsid(profileName, profile, flags);
  if (!eteamsid) throw new E10Error('auth', 'portal_session_missing', '缺少门户会话 ETEAMSID');

  const H = {
    'content-type': 'application/json;charset=UTF-8',
    accept: 'application/json, text/plain, */*',
    eteamsid,
    langtype: flagStr(flags, 'lang', 'zh_CN'),
    timezoneoffset: flagStr(flags, 'tz', '-480'),
  };
  const callApi = async (p, body, ebb) => {
    const h = { ...H };
    if (ebb) h.ebbusinessid = ebb;
    const rsp = await fetch(`${baseUrl}${p}`, {
      method: body ? 'POST' : 'GET', headers: h,
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'include', signal: AbortSignal.timeout(flagInt(flags, 'timeout', 30000)),
    });
    const text = await rsp.text();
    let data; try { data = JSON.parse(text); } catch { data = { raw: text.slice(0, 2000) }; }
    return { ok: rsp.ok, status: rsp.status, data };
  };

  // 1) 预建草稿 + 取鉴权
  const bp = await callApi(`/api/workflow/core/flowPage/loadBaseParam?isCreate=1&workflowId=${workflowId}`,
    { workflowId: String(workflowId), isCreate: 1, isMobile: 0 });
  const cp = (bp.data && bp.data.data && bp.data.data.commonParam) || {};
  const requestId = cp.requestId;
  if (!requestId) {
    const result = { ok: false, status: 'PRECREATE_FAILED', message: 'loadBaseParam 未返回 requestId', raw: JSON.stringify(bp.data).slice(0, 300) };
    if (flags && flags.__quiet) { flags.__result = result; return result; }
    json(result); return result;
  }

  // 字段 → dataDetails（form/core 格式）
  const dataDetails = Object.entries(fieldMap).map(([fid, v]) => {
    const ff = { formField: { id: String(fid) } };
    if (v && typeof v === 'object' && v.optionId) return { ...ff, dataOptions: [{ optionId: String(v.optionId), content: String(v.content || '') }] };
    return { ...ff, content: String(v) };
  });
  const fid = formId || '1029982704398671874';      // 请假申请默认 formId
  const lid = layoutId || '1029982704398671936';    // 请假申请默认 layoutId
  const mlid = multiLayoutId || '1029982704398671935';
  const formData = {
    module: 'workflow', presetDataId: requestId, dataDetails,
    client: 'pc', dataStatus: 'submit',
    form: { id: fid }, formLayout: { id: lid }, multipleLayoutId: mlid,
  };
  const saveBody = {
    module: 'workflow',
    customParam: {
      isCreate: true, requestId, isTest: false, secretLevel: '40', secretLevelValidity: '',
      nodeId: cp.fixedNodeId, workflowId: String(workflowId), type: 2,
      authSignatureStr: cp.authSignatureStr, authStr: cp.authStr,
      identityId: userid, identityType: 0, monitorEditFormData: false,
    },
    employeeId: userid, permissionId: cp.permissionId || '1029987445992235025',
    effectValues: [String(workflowId), String(cp.fixedNodeId)], formData,
  };

  // 2) 存字段
  const save = await callApi(`/api/workflow/core/form/core/saveFormData?formId=${fid}`, saveBody);
  const saveOk = save.data && (String(save.data.code) === '200' || save.data.status === true);
  if (!saveOk) {
    const result = { ok: false, status: 'SAVE_FAILED', requestId, message: '表单数据保存失败', data: save.data };
    if (flags && flags.__quiet) { flags.__result = result; return result; }
    json(result); return result;
  }

  // 3) 提交流转
  const fcBody = {
    workflowId: String(workflowId), isCreate: true, apiModule: 'workflow',
    identityId: userid, identityType: 0, requestId,
    userCurrentNodeId: cp.userCurrentNodeId || cp.fixedNodeId,
    isAgent: false, beAgentId: '0', fixedNodeId: cp.fixedNodeId,
    authStr: cp.authStr, authSignatureStr: cp.authSignatureStr, isTest: false,
    pageKey: `create_${workflowId}_${Date.now()}`, requestLevel: '0', secLevel: '40', secValidity: '',
    needWfBack: true, sameOperateId: null, customBtnId: null, confirmSecondSubmit: false,
    selectFlowParam: null, freeChoiceNodeIds: null, nodeAddOperators: null,
    dataId: requestId, recordId: '0',
    saveFormTime: new Date().toISOString().slice(0, 19).replace('T', ' '),
    voteSubmit: false, sealId: null, unNeedVerifyPrivacyAgreement: 1, remark,
    attachments: [], fileData: [], locationData: {},
    comment: { relevanceList: [], imAtContent: '', originContent: '', atLinkList: [], content: '_weaverMte_' },
    quoteData: [], fullTextAnnotationData: [],
    signatureData: { signatureImgId: '' }, userSignatureData: { signatureImgId: '' },
    src: 'save', clientType: 0,
  };
  const sub = await callApi('/api/workflow/core/flow/create', fcBody, requestId);
  const subData = sub.data || {};
  const ok = subData.status === true || String(subData.resultType).includes('SUCCESS');
  const result = {
    ok, status: ok ? 'CREATED_SUBMITTED' : 'SUBMIT_FAILED',
    requestId, requestName: subData.requestName || title || '',
    resultType: subData.resultType || '', message: subData.resultMessage || '',
    fields: Object.keys(fieldMap), workflowId: String(workflowId), userid,
    nextStep: ok ? '流程已发起并提交。' : '提交未成功，请检查 resultMessage。',
  };
  if (flags && flags.__quiet) { flags.__result = result; return result; }
  json(result);
  return result;
}

async function run(positional, flags) {
  const sub = positional[0];
  if (sub === 'call') return call(positional.slice(1), flags);
  if (sub === 'create-workflow') return createWorkflow(positional.slice(1), flags);
  if (sub === 'submit-workflow') return submitWorkflow(positional.slice(1), flags);
  if (sub === 'apply-workflow') return applyWorkflow(positional.slice(1), flags);
  throw new E10Error('usage', 'unknown_subcommand', `未知子命令：portal ${sub}（可用：call / create-workflow / submit-workflow / apply-workflow）`);
}

module.exports = { run, call, createWorkflow, submitWorkflow, applyWorkflow, getEteamsid, portalHeaders };
