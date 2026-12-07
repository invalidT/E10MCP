'use strict';

/**
 * 渲染契约：把接口返回的 data 渲染成可直接呈现的 Markdown。
 * 规则按 operation id 声明，独立于 catalog（catalog 由工具自动生成，不手改）。
 *
 * 设计：CLI 算好话术，Agent 原样输出，避免每个 skill 各写一遍渲染口径。
 */

const MAX_ROWS = 20;

function esc(v) {
  return String(v ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

function pick(obj, ...keys) {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null && obj[k] !== '') return obj[k];
  }
  return '';
}

/** 从各种 envelope 形态里取列表行 */
function rowsOf(data) {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  const candidates = [
    data.dataList, data.rows, data.list, data.records,
    data.employeeList, data.users, data.orgList,
    data.data?.dataList, data.data?.rows, data.data?.list, data.data?.records,
    data.message?.dataList,
  ];
  for (const c of candidates) {
    if (Array.isArray(c)) return c;
  }
  return [];
}

function totalOf(data, rows) {
  const n = pick(data, 'total', 'totalCount', 'count', 'totalSize', 'recordCount',
    data.data?.total, data.data?.count, data.message?.total);
  if (n !== '' && !Number.isNaN(Number(n))) return Number(n);
  return rows.length;
}

function table(headers, rows) {
  if (!rows.length) return '（无数据）';
  const line = (cells) => `| ${cells.map(esc).join(' | ')} |`;
  const sep = `| ${headers.map(() => '---').join(' | ')} |`;
  return [line(headers), sep, ...rows.map(line)].join('\n');
}

const RENDERERS = {
  // 流程列表
  'workflow.todo': renderWorkflowList,
  'workflow.done': renderWorkflowList,
  'workflow.mine': renderWorkflowList,
  'workflow.todoCount': renderCount,
  'workflow.doneCount': renderCount,
  'workflow.mineCount': renderCount,
  // 组织
  'org.tree': renderOrgTree,
  'org.deptUsers': renderUserList,
  'org.employeeQuery': renderUserList,
  'org.allUsers': renderUserList,
  // CRM
  'crm.customers': renderCrmList,
  'crm.contacts': renderCrmList,
  'crm.opportunity': renderCrmList,
};

function renderWorkflowList(data, op) {
  const rows = rowsOf(data);
  const total = totalOf(data, rows);
  const shown = rows.slice(0, MAX_ROWS).map((r) => [
    pick(r, 'requestName', 'requestname', 'title'),
    pick(r, 'requestMark', 'requestmark', 'requestId', 'requestid'),
    pick(r, 'creatorName', 'creatorname', 'creator'),
    pick(r, 'receiveTime', 'receivetime', 'createTime'),
  ]);
  const head = `共 ${total} 条${total > shown.length ? `，显示前 ${shown.length} 条` : ''}：`;
  return `${head}\n\n${table(['标题', '编号', '发起人', '接收时间'], shown)}`;
}

function renderCount(data) {
  const n = pick(data, 'count', 'total', 'data.count', data.data?.count);
  return `共 ${n === '' ? '0' : n} 条。`;
}

function renderUserList(data) {
  const rows = rowsOf(data);
  const total = totalOf(data, rows);
  const shown = rows.slice(0, MAX_ROWS).map((r) => [
    pick(r, 'name', 'lastname', 'username'),
    pick(r, 'id', 'userid', 'employeeId'),
    pick(r, 'departmentname', 'deptName', 'department'),
    pick(r, 'jobNum', 'workcode', 'jobnum'),
  ]);
  const head = `共 ${total} 人${total > shown.length ? `，显示前 ${shown.length} 人` : ''}：`;
  return `${head}\n\n${table(['姓名', 'userid', '部门', '工号'], shown)}`;
}

function renderOrgTree(data) {
  const rows = rowsOf(data);
  const shown = rows.slice(0, MAX_ROWS).map((r) => [
    pick(r, 'name', 'orgName', 'departmentname'),
    pick(r, 'type', 'orgType'),
    pick(r, 'id', 'orgId'),
  ]);
  return `组织共 ${rows.length} 个节点：\n\n${table(['名称', '类型', 'ID'], shown)}`;
}

function renderCrmList(data, op) {
  const rows = rowsOf(data);
  const total = totalOf(data, rows);
  const shown = rows.slice(0, MAX_ROWS).map((r) => [
    pick(r, 'name', 'customername', 'title'),
    pick(r, 'id', 'customerid', 'contactid'),
    pick(r, 'mobile', 'phone', 'telephone'),
    pick(r, 'owner', 'ownerName', 'creater'),
  ]);
  const head = `共 ${total} 条${total > shown.length ? `，显示前 ${shown.length} 条` : ''}：`;
  return `${head}\n\n${table(['名称', 'ID', '电话', '负责人'], shown)}`;
}

/**
 * 生成渲染文本。无匹配渲染器时返回 null（由 skill 自行组织摘要）。
 */
function render(operationId, data) {
  const fn = RENDERERS[operationId];
  if (!fn) return null;
  try {
    return fn(data, { id: operationId });
  } catch {
    return null;
  }
}

module.exports = { render, RENDERERS };
