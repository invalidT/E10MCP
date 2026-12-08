'use strict';

/**
 * 业务快捷命令：把高频场景映射到具体 operation，减少记参数的成本。
 * 全部支持 --param k=v 追加/覆盖参数，--page/--size 分页，--json 输出完整 envelope。
 */

const fs = require('node:fs');
const path = require('node:path');
const { E10Error } = require('../errors');
const catalog = require('../catalog');
const store = require('../config');
const { out, json, printResult } = require('../output');
const renderer = require('../render');
const envpack = require('./envpack');
const { flagStr, flagBool, flagInt } = require('../args');
const { parsePairs } = require('./api');
const { OpenApiClient } = require('../client');

/** @type {Array<{name:string, op:string, desc:string, paged?:boolean, download?:boolean, input?:Function, usage?:string}>} */
const SHORTCUTS = [
  /* ---------------- 组织架构 ---------------- */
  {
    name: 'org depts',
    op: 'org.deptList',
    desc: '查询部门列表',
    input: (pos, f) => ({ status: flagStr(f, 'status', 'all'), isDelete: 'all', ...(flagStr(f, 'dept') ? { depid: flagStr(f, 'dept') } : {}) }),
  },
  {
    name: 'org tree',
    op: 'org.tree',
    desc: '查询组织架构（含分部、部门）',
    input: () => ({ current: 1, pageSize: 500, containDisableOrg: false }),
  },
  {
    name: 'org users',
    op: 'org.deptUsers',
    desc: '查询部门成员',
    input: (pos, f) => ({
      depid: flagStr(f, 'dept') || pos[0],
      status: flagStr(f, 'status', 'normal'),
      fetch_child: flagStr(f, 'child', '1'),
    }),
    usage: 'e10 org users --dept <部门ID> [--child 0|1] [--status normal|unavailable|invited|ALL]',
  },
  {
    name: 'org search-user',
    op: 'org.employeeQuery',
    desc: '按姓名/工号/账号搜索人员',
    input: (pos, f) => {
      const name = flagStr(f, 'name') || pos[0];
      if (!name) throw new E10Error('usage', 'name_required', '用法：e10 org search-user --name 张三');
      const input = { nameLikeList: [name], current: 1, pageSize: 20, containUserInfo: true };
      const jobNum = flagStr(f, 'job-num');
      const account = flagStr(f, 'account');
      if (jobNum) input.jobNumList = [jobNum];
      if (account) input.account = account;
      return input;
    },
    usage: 'e10 org search-user --name 张三 [--job-num 工号] [--account 账号]',
  },
  {
    name: 'org user',
    op: 'org.userGet',
    desc: '查询单个成员信息',
    input: (pos, f) => ({ userid: flagStr(f, 'userid') || pos[0] }),
    usage: 'e10 org user <userid>',
  },

  /* ---------------- 工作流程 ---------------- */
  {
    name: 'workflow todo',
    op: 'workflow.todo',
    desc: '查询我的待办流程',
    paged: true,
    input: (pos, f) => ({ mergeShow: true, ...(flagStr(f, 'name') ? { requestname: flagStr(f, 'name') } : {}) }),
  },
  {
    name: 'workflow done',
    op: 'workflow.done',
    desc: '查询我的已办流程',
    paged: true,
    input: (pos, f) => ({ mergeShow: true, ...(flagStr(f, 'name') ? { requestname: flagStr(f, 'name') } : {}) }),
  },
  {
    name: 'workflow mine',
    op: 'workflow.mine',
    desc: '查询我发起的流程',
    paged: true,
    input: (pos, f) => ({ mergeShow: true, ...(flagStr(f, 'name') ? { requestname: flagStr(f, 'name') } : {}) }),
  },
  {
    name: 'workflow todo-count',
    op: 'workflow.todoCount',
    desc: '统计待办数量',
    input: () => ({ mergeShow: true }),
  },
  {
    name: 'workflow done-count',
    op: 'workflow.doneCount',
    desc: '统计已办数量',
    input: () => ({ mergeShow: true }),
  },
  {
    name: 'workflow mine-count',
    op: 'workflow.mineCount',
    desc: '统计我发起的数量',
    input: () => ({ mergeShow: true }),
  },
  {
    name: 'workflow detail',
    op: 'workflow.detail',
    desc: '查询流程流转数据/详情',
    input: (pos, f) => ({ requestId: requireId(pos, f, 'requestId', 'e10 workflow detail <requestId>') }),
    usage: 'e10 workflow detail <requestId>',
  },
  {
    name: 'workflow log',
    op: 'workflow.log',
    desc: '查询流程签字意见',
    input: (pos, f) => ({ requestId: requireId(pos, f, 'requestId', 'e10 workflow log <requestId>') }),
    usage: 'e10 workflow log <requestId>',
  },
  {
    name: 'workflow approve',
    op: 'workflow.approve',
    desc: '同意/提交流程',
    input: (pos, f) => ({
      requestId: requireId(pos, f, 'requestId', 'e10 workflow approve <requestId> --remark 同意'),
      remark: flagStr(f, 'remark', '同意'),
      ...(flagStr(f, 'node-id') ? { userCurrentNodeId: flagStr(f, 'node-id') } : {}),
    }),
    usage: 'e10 workflow approve <requestId> [--remark 同意] [--node-id 当前节点ID]',
  },
  {
    name: 'workflow reject',
    op: 'workflow.reject',
    desc: '退回流程',
    input: (pos, f) => {
      const remark = flagStr(f, 'remark');
      if (!remark) throw new E10Error('usage', 'remark_required', '退回流程必须给出 --remark 退回意见');
      return {
        requestId: requireId(pos, f, 'requestId', 'e10 workflow reject <requestId> --remark 意见'),
        remark,
        RejectToType: flagStr(f, 'to-type', '1'),
        ...(flagStr(f, 'to-node') ? { RejectToNodeid: flagStr(f, 'to-node') } : {}),
      };
    },
    usage: 'e10 workflow reject <requestId> --remark 退回意见 [--to-type 1] [--to-node 节点ID]',
  },
  {
    name: 'workflow withdraw',
    op: 'workflow.withdraw',
    desc: '撤回流程',
    input: (pos, f) => ({
      requestId: requireId(pos, f, 'requestId', 'e10 workflow withdraw <requestId>'),
      remark: flagStr(f, 'remark', '撤回'),
      isremind: flagStr(f, 'isremind', '0'),
    }),
  },
  {
    name: 'workflow defs',
    op: 'workflow.defList',
    desc: '查询工作流定义（按名称/类型）',
    input: (pos, f) => ({
      workflowType: Number(flagStr(f, 'type', '-1')),
      ...(flagStr(f, 'name') ? { workflowName: flagStr(f, 'name') } : {}),
      ...(flagStr(f, 'status') ? { status: flagStr(f, 'status') } : {}),
    }),
    usage: 'e10 workflow defs [--name 流程名] [--type 类型ID] [--status 1]',
  },

  /* ---------------- 业务表单 ---------------- */
  {
    name: 'form categories',
    op: 'form.v2.classify',
    desc: '查询表单分类',
    input: () => ({}),
  },
  {
    name: 'form fields',
    op: 'form.v2.getFieldById',
    desc: '查询表单字段定义',
    input: (pos, f) => ({ id: requireId(pos, f, 'form-id', 'e10 form fields --form-id <表单ID>') }),
    usage: 'e10 form fields --form-id <表单ID>',
  },
  {
    name: 'form data',
    op: 'form.v2.getInfoByID',
    desc: '按表单ID查询表单数据',
    paged: true,
    input: (pos, f) => ({ id: requireId(pos, f, 'form-id', 'e10 form data --form-id <表单ID>') }),
    usage: 'e10 form data --form-id <表单ID> [--page 1 --size 20]',
  },

  /* ---------------- CRM ---------------- */
  {
    name: 'crm customers',
    op: 'crm.v2.search',
    desc: '搜索客户',
    input: (pos, f) => crmQuery('customer', pos, f),
    usage: 'e10 crm customers --keyword 泛微 [--page 1 --size 20]',
  },
  {
    name: 'crm contacts',
    op: 'crm.v2.search.contact',
    desc: '搜索联系人',
    input: (pos, f) => crmQuery('contact', pos, f),
    usage: 'e10 crm contacts --keyword 张三',
  },
  {
    name: 'crm opportunity',
    op: 'crm.v2.get.opportunity',
    desc: '查询商机详情',
    input: (pos, f) => ({ module: 'opportunity', id: requireId(pos, f, 'id', 'e10 crm opportunity --id <商机ID>') }),
    usage: 'e10 crm opportunity --id <商机ID>',
  },

  /* ---------------- 项目 / 任务 ---------------- */
  {
    name: 'project mine',
    op: 'mainline.v2.mineInfo',
    desc: '查询我的项目',
    input: () => ({}),
  },

  /* ---------------- 考勤 ---------------- */
  {
    name: 'attend balance',
    op: 'attend.vacationBalance',
    desc: '查询假期余额',
    input: () => ({}),
  },

  /* ---------------- 文档 ---------------- */
  {
    name: 'doc list',
    op: 'doc.folderList',
    desc: '查询目录下的文档列表',
    input: (pos, f) => ({ folderId: flagStr(f, 'folder') || pos[0] }),
    usage: 'e10 doc list --folder <目录ID>',
  },
  {
    name: 'doc download',
    op: 'doc.download',
    desc: '按 fileId 下载文件',
    download: true,
    input: (pos, f) => ({ fileId: requireId(pos, f, 'file-id', 'e10 doc download --file-id <fileId> --save ./a.docx') }),
    usage: 'e10 doc download --file-id <fileId> [--save ./file]',
  },
  {
    name: 'doc upload',
    op: 'doc.upload',
    desc: '上传本地文件',
    upload: true,
    input: (pos, f) => ({}),
    usage: 'e10 doc upload --file @D:/path/a.docx',
  },
];

function requireId(pos, flags, flagName, usage) {
  const v = flagStr(flags, flagName) || pos[0];
  if (!v) throw new E10Error('usage', 'id_required', `缺少参数，用法：${usage}`);
  return v;
}

function crmQuery(module, pos, flags) {
  const keyword = flagStr(flags, 'keyword') || pos[0];
  const page = flagInt(flags, 'page', 1);
  const size = flagInt(flags, 'size', 20);
  const query = { pageNo: String(page), pageSize: String(size), conditions: [] };
  if (keyword) {
    query.conditions.push({ propertyName: 'name', compareType: 'like', propertyValue: keyword });
  }
  return { module, query };
}

function find(name) {
  const spec = SHORTCUTS.find((s) => s.name === name);
  if (!spec) throw new E10Error('usage', 'unknown_command', `未知命令：${name}`);
  return spec;
}

function applyPaging(spec, op, input, flags) {
  if (!spec.paged) return input;
  const page = flagInt(flags, 'page', 1);
  const size = flagInt(flags, 'size', 10);
  const names = new Set((op.params || []).map((p) => p.name));
  if (names.has('pageNo')) return { ...input, pageNo: page, pageSize: size };
  if (names.has('current')) return { ...input, current: page, pageSize: size };
  return input;
}

async function run(name, positional, flags) {
  envpack.assertReady(flagStr(flags, 'profile'), flags);
  const spec = find(name);
  const op = catalog.resolve(spec.op);
  const profile = store.getProfile(flagStr(flags, 'profile'));
  const as = flagStr(flags, 'as');
  if (as) profile.as = as;
  const client = new OpenApiClient(profile);

  let input = spec.input ? spec.input(positional, flags) : {};
  input = applyPaging(spec, op, input, flags);
  input = { ...input, ...parsePairs(flags.param) };

  if (spec.download) {
    const { fileId } = input;
    const dest = flagStr(flags, 'save', path.resolve(process.cwd(), String(fileId)));
    const file = await client.download(`/api/file/v2/common/download/${encodeURIComponent(fileId)}`, {});
    fs.mkdirSync(path.dirname(path.resolve(dest)), { recursive: true });
    fs.writeFileSync(dest, file.buffer);
    if (flagBool(flags, 'json')) return json({ ok: true, savedTo: path.resolve(dest), size: file.buffer.length });
    out(`✓ 已下载 ${file.buffer.length} 字节 → ${path.resolve(dest)}`);
    return undefined;
  }

  if (spec.upload) {
    const spec2 = flagStr(flags, 'file');
    if (!spec2) throw new E10Error('usage', 'file_required', '用法：e10 doc upload --file @D:/path/a.docx');
    const filePath = spec2.startsWith('@') ? spec2.slice(1) : spec2;
    const fields = { ...parsePairs(flags.param) };
    const result = await client.upload(op.path, { file: filePath, fields, fieldName: flagStr(flags, 'field', 'file') });
    return printResult({ ok: true, operation: { id: op.id, method: op.method, path: op.path }, data: result.data }, {
      asJson: flagBool(flags, 'json'),
    });
  }

  const result = await client.call(op, input, { authIn: flagStr(flags, 'auth-in', 'query') });
  const rendered = renderer.render(op.id, result.data);
  printResult(rendered ? { ...result, renderMarkdown: rendered } : result, { asJson: flagBool(flags, 'json') });
  return undefined;
}

function helpRows() {
  return SHORTCUTS.map((s) => [s.name, s.desc, s.usage || '']);
}

module.exports = { run, helpRows, SHORTCUTS };
