#!/usr/bin/env node
/**
 * build-catalog.mjs
 * 解析《泛微 e-cology 开放平台接口文档汇总》Markdown，生成机器可读的 operation 目录。
 *
 * 用法：
 *   node tools/build-catalog.mjs [--doc <path>] [--out <dir>]
 *
 * 默认读取：D:/公司文件/开放平台文档/开放平台接口文档汇总_10.0.2501.01.md
 * 输出：catalog/catalog.json、catalog/INDEX.md
 */
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const argv = process.argv.slice(2);
const argOf = (name, fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};

const DOC = argOf('--doc', 'D:/公司文件/开放平台文档/开放平台接口文档汇总_10.0.2501.01.md');
const OUT_DIR = path.resolve(ROOT, argOf('--out', 'catalog'));

/** 中文一级分类 -> 英文分组（用于 CLI 过滤与 skills 分组） */
const GROUP_MAP = {
  认证: 'auth',
  免登: 'sso',
  部门: 'org',
  岗位: 'org',
  职级: 'org',
  人员: 'org',
  客户: 'crm',
  联系人: 'crm',
  线索: 'crm',
  商机: 'crm',
  订单: 'crm',
  产品: 'crm',
  资金: 'crm',
  项目: 'project',
  任务: 'project',
  考勤: 'attend',
  工作流程: 'workflow',
  业务表单: 'form',
  日报: 'report',
  报告: 'report',
  会议管理: 'meeting',
  日程: 'meeting',
  知识文档: 'doc',
  公文管理: 'doc',
  消息中心: 'message',
  通知公告: 'message',
  邮件: 'message',
  电子费控: 'expense',
  云桥: 'bridge',
  系统集成: 'integration',
  基础架构: 'base',
  'e-Builder': 'ebuilder',
  国际化: 'i18n',
  其它: 'misc',
};

/** 二级分类英文简称：同一路径被多个业务对象复用（如 /crm/v2/create）时用于消歧 */
const SUB_SLUG = {
  客户: 'customer',
  联系人: 'contact',
  线索: 'clue',
  资金: 'capital',
  订单: 'order',
  产品: 'product',
  商机: 'opportunity',
  部门: 'dept',
  岗位: 'position',
  职级: 'rank',
  人员: 'employee',
  项目: 'project',
  任务: 'task',
  考勤: 'attend',
  业务表单: 'form',
  日报: 'daily',
  报告: 'report',
  会议管理: 'meeting',
  日程: 'schedule',
  知识文档: 'doc',
  消息中心: 'message',
  通知公告: 'placard',
  邮件: 'mail',
  电子费控: 'expense',
  云桥: 'bridge',
  系统集成: 'integration',
  基础架构: 'base',
  'e-Builder': 'ebuilder',
  国际化: 'i18n',
  工作流程: 'workflow',
};

/**
 * 常用接口的语义化别名：alias 更短、更贴近业务语义，CLI 与 skills 里优先使用。
 * 键为文档中的请求路径（去掉 {OpenApiOrigin}）。
 */
const ALIASES = {
  '/oauth2/authorize': 'auth.code',
  '/oauth2/access_token': 'auth.token',
  '/oauth2/refresh_token': 'auth.refreshToken',

  '/api/hrm/restful/queryOrg': 'org.tree',
  '/department/v2/list': 'org.deptList',
  '/department/v2/get': 'org.deptGet',
  '/api/hrm/restful/syncDepartment': 'org.syncDept',
  '/api/hrm/restful/syncSubcompany': 'org.syncSubcompany',
  '/api/hrm/restful/syncEmployee': 'org.syncEmployee',
  '/api/hrm/restful/queryEmployee': 'org.employeeQuery',
  '/api/hrm/restful/syncPosition': 'org.syncPosition',
  '/api/hrm/restful/syncExtra': 'org.syncExtra',
  '/user/v3/findAllUsers': 'org.allUsers',
  '/user/v3/departmentUsers': 'org.deptUsers',
  '/user/v3/get': 'org.userGet',

  '/api/workflow/list/paService/v1/getToDoWorkflowRequestList': 'workflow.todo',
  '/api/workflow/list/paService/v1/getToDoWorkflowRequestCount': 'workflow.todoCount',
  '/api/workflow/list/paService/v1/getHandledWorkflowRequestList': 'workflow.done',
  '/api/workflow/list/paService/v1/getHandledWorkflowRequestCount': 'workflow.doneCount',
  '/api/workflow/list/paService/v1/getMyWorkflowRequestList': 'workflow.mine',
  '/api/workflow/list/paService/v1/getMyWorkflowRequestCount': 'workflow.mineCount',
  '/api/workflow/list/paService/v1/getAllWorkflowRequestList': 'workflow.all',
  '/api/workflow/list/paService/v1/getCreateWorkflowList': 'workflow.creatable',
  '/api/workflow/core/paService/v1/submitRequest': 'workflow.approve',
  '/api/workflow/core/paService/v1/rejectRequest': 'workflow.reject',
  '/api/workflow/core/paService/v1/withdrawRequest': 'workflow.withdraw',
  '/api/workflow/core/paService/v1/doCreateRequest': 'workflow.create',
  '/api/workflow/core/paService/v2/doCreateRequest': 'workflow.createV2',
  '/api/workflow/core/paService/v1/deleteRequest': 'workflow.delete',
  '/api/workflow/core/paService/v1/getRequestLog': 'workflow.log',
  '/api/workflow/core/paService/v1/getRequestOperatorInfo': 'workflow.detail',
  '/api/workflow/core/paService/v1/saveRequestLog': 'workflow.saveRemark',
  '/api/workflow/core/paService/v1/doForceDrawBack': 'workflow.forceWithdraw',
  '/api/workflow/core/paService/v1/doForceOver': 'workflow.forceEnd',
  '/api/workflow/pathdef/openapi/getBaseInfoByCondition': 'workflow.defList',
  '/api/workflow/pathdef/openapi/getNodeInfoByCondition': 'workflow.defNodes',

  '/api/attend/web/open/check': 'attend.check',
  '/api/attend/web/open/getSignInData': 'attend.signIn',
  '/api/attend/web/open/getSignOutData': 'attend.signOut',
  '/api/attend/web/open/getVacationBalance': 'attend.vacationBalance',
  '/api/generic/invoke/attend/saveFlowData': 'attend.saveFlow',

  '/api/task/v3/create': 'project.createTask',
  '/api/task/v3/update': 'project.updateTask',
  '/api/task/v3/status/changeableList': 'project.taskStatusList',

  '/api/crm/v2/employeeComment': 'crm.contactRecord',
  '/api/crm/common/comment/createComment': 'crm.opportunityComment',

  '/api/file/v2/common/upload': 'doc.upload',
  '/api/file/v2/common/upload/base64': 'doc.uploadBase64',
  '/api/file/v2/common/download/{fileId}': 'doc.download',
  '/api/doc/document/v2/info': 'doc.info',
  '/api/doc/document/v2/folderDocList': 'doc.folderList',
  '/api/doc/document/v2/docCount': 'doc.count',

  '/api/mc/msg/sendMsg': 'message.send',
  '/api/mc/msg/markMsg': 'message.mark',
  '/api/my/workWait/queryWorkWaitList': 'message.waitList',
  '/api/placard/v1/allDatas': 'message.placards',
  '/api/mail/send/v1/sendInternalMail': 'mail.send',

  '/api/basicserver/v1/logincheck/checkAccount': 'base.checkAccount',

  '/api/bs/open/auth/third': 'sso.thirdAuth',
  '/papi/open/singleSignon': 'sso.singleSignOn',
};

function splitBlocks(text) {
  const lines = text.split(/\r?\n/);
  const blocks = [];
  let buf = [];
  for (const line of lines) {
    if (/^\s*---\s*$/.test(line)) {
      blocks.push(buf);
      buf = [];
      continue;
    }
    buf.push(line);
  }
  blocks.push(buf);
  return blocks;
}

function parseTable(tableLines) {
  const rows = [];
  for (const raw of tableLines) {
    const line = raw.trim();
    if (!line.startsWith('|')) continue;
    const cells = line.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
    if (cells.every((c) => c === '')) continue;
    if (cells.every((c) => /^:?-{2,}:?$/.test(c) || c === '')) continue;
    rows.push(cells);
  }
  if (rows.length === 0) return [];
  const header = rows[0];
  const isHeader = /参数|字段|名称/.test(header[0] || '') || /必选|类型/.test(header[1] || '');
  const body = isHeader ? rows.slice(1) : rows;
  const out = [];
  for (const cells of body) {
    const name = (cells[0] || '').replace(/\*\*/g, '').trim();
    if (!name) continue;
    let required = cells[1] || '';
    let type = cells[2] || '';
    let desc = cells[3] || '';
    // 少数表把「类型/说明」顺序颠倒，做一次纠偏
    if (/^(String|Int|Long|Integer|Boolean|Object|List|Map|Array|Date)/i.test(required)) {
      type = required;
      required = cells[2] || '';
      desc = cells[3] || cells[2] || '';
    }
    out.push({
      name,
      required: /^(是|Y|yes|true|必填|必选)$/i.test(required),
      type: type.replace(/\*\*/g, '').trim(),
      desc: desc.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim().slice(0, 300),
    });
  }
  return out;
}

function pathFromUrlLine(line) {
  let s = line.replace(/^-\s*/, '').trim();
  s = s.replace(/^\{[^}]+\}/, ''); // 仅去掉最前面的 {OpenApiOrigin} 占位域名，保留 {fileId} 这类路径参数
  const m = s.match(/^(?:https?:\/\/[^/\s]+)?(\/[^\s`?#]*)/);
  if (!m) return null;
  let p = m[1].replace(/[，。,.]$/, '');
  if (!p || p === '/') return null;
  return p;
}

function parseDoc(text) {
  const blocks = splitBlocks(text);
  const ops = [];
  let currentGroup = '其它';
  const seenIds = new Map();
  const usedAliases = new Set();
  const pathOwners = new Map();

  for (const block of blocks) {
    const blockText = block.join('\n');
    // 记录本块内出现的二级标题，作为后续块的一级分类
    for (const line of block) {
      const h2 = line.match(/^##\s+(.+)$/);
      if (h2) currentGroup = h2[1].trim();
    }

    const urlIdx = block.findIndex((l) => /^\*\*请求URL/.test(l.trim()));
    if (urlIdx < 0) continue;

    // 标题 = 请求URL 之前最后一个 2~5 级标题
    let title = '';
    for (let i = urlIdx; i >= 0; i -= 1) {
      const h = block[i].match(/^(#{2,5})\s+(.+)$/);
      if (h) {
        title = h[2].trim();
        break;
      }
    }
    if (!title) continue;

    // URL 行：紧跟「请求URL」之后、下一个加粗标记之前的列表项
    const urlLines = [];
    for (let i = urlIdx + 1; i < block.length; i += 1) {
      const l = block[i].trim();
      if (!l) {
        if (urlLines.length) break;
        continue;
      }
      if (/^\*\*/.test(l)) break;
      if (l.startsWith('- ')) urlLines.push(l);
      else if (urlLines.length) break;
    }
    const paths = urlLines.map(pathFromUrlLine).filter(Boolean);
    if (!paths.length) continue;

    const methodIdx = block.findIndex((l) => /^\*\*请求方式/.test(l.trim()));
    let method = 'GET';
    let methodNote = '';
    if (methodIdx >= 0) {
      for (let i = methodIdx + 1; i < block.length; i += 1) {
        const l = block[i].trim();
        if (!l) {
          if (methodNote) break;
          continue;
        }
        if (/^\*\*/.test(l) && methodNote) break;
        if (l.startsWith('- ')) {
          const v = l.slice(2).trim();
          const um = v.match(/^(GET|POST|PUT|DELETE|PATCH)\b/i);
          if (um) method = um[1].toUpperCase();
          else if (v && !/^\*\*/.test(v)) methodNote = v.replace(/\*\*/g, '').slice(0, 200);
        } else if (methodNote) break;
      }
    }

    // 参数表：收集块内所有表格，第一个为「参数」，后续按前置加粗标题命名
    const tables = [];
    let caption = '参数';
    for (let i = 0; i < block.length; i += 1) {
      const l = block[i].trim();
      const bold = l.match(/^\*\*(.+?)[：:]\*\*$/);
      if (bold) {
        const c = bold[1].trim();
        if (/参数|字段|说明/.test(c)) caption = c.replace(/[（(].*?[)）]/g, '').trim();
      }
      if (l.startsWith('|')) {
        const tableLines = [];
        let j = i;
        while (j < block.length && block[j].trim().startsWith('|')) {
          tableLines.push(block[j]);
          j += 1;
        }
        const rows = parseTable(tableLines);
        if (rows.length) tables.push({ caption, rows });
        i = j - 1;
      }
    }

    // 备注
    const notes = [];
    const noteIdx = block.findIndex((l) => /^\*\*备注/.test(l.trim()));
    if (noteIdx >= 0) {
      for (let i = noteIdx + 1; i < block.length; i += 1) {
        const l = block[i].trim();
        if (/^\*\*(?!\*)/.test(l) && !/^\*\*备注/.test(l)) break;
        if (l.startsWith('- ')) notes.push(l.slice(2).replace(/\*\*/g, '').trim().slice(0, 300));
      }
    }

    // 简要描述
    let summary = '';
    for (let i = 0; i < urlIdx; i += 1) {
      const l = block[i].trim();
      if (l.startsWith('- ') && !l.startsWith('- **')) {
        summary = l.slice(2).replace(/\*\*/g, '').trim();
        break;
      }
    }

    const primaryPath = paths[0];
    const group = GROUP_MAP[currentGroup] || 'misc';
    let id = primaryPath.replace(/^\//, '').replace(/^api\//, '').replace(/[{}]/g, '').replace(/\//g, '.');
    // 别名只在首个出现的正式章节生效；「对接说明 / 快速入门」里的示例 URL 不占用别名
    const alias = group !== 'misc' && ALIASES[primaryPath] && !usedAliases.has(ALIASES[primaryPath])
      ? ALIASES[primaryPath]
      : '';
    if (alias) {
      id = alias;
      usedAliases.add(alias);
    }

    // 同一路径被不同业务对象复用（/crm/v2/create 等）时，用二级分类消歧
    const baseKey = primaryPath;
    if (!alias && pathOwners.has(baseKey) && pathOwners.get(baseKey) !== currentGroup) {
      const sub = SUB_SLUG[currentGroup];
      if (sub) id = `${id}.${sub}`;
    }
    pathOwners.set(baseKey, currentGroup);

    const count = seenIds.get(id) || 0;
    seenIds.set(id, count + 1);
    const uniqueId = count === 0 ? id : `${id}#${count + 1}`;

    const mainParams = tables.length ? tables[0].rows : [];
    ops.push({
      id: uniqueId,
      alias,
      group,
      domain: currentGroup,
      title,
      summary,
      method,
      path: primaryPath,
      paths,
      methodNote,
      params: mainParams,
      subParams: tables.slice(1).map((t) => ({ caption: t.caption, params: t.rows })),
      notes,
    });
  }
  return ops;
}

function buildIndex(ops, meta) {
  const byGroup = new Map();
  for (const op of ops) {
    if (!byGroup.has(op.group)) byGroup.set(op.group, []);
    byGroup.get(op.group).push(op);
  }
  const lines = [];
  lines.push('# 开放平台接口目录');
  lines.push('');
  lines.push(`> 由 \`tools/build-catalog.mjs\` 自动生成，来源：${meta.source}`);
  lines.push(`> 版本：${meta.version}　接口总数：${ops.length}　生成时间：${meta.generatedAt}`);
  lines.push('');
  lines.push('调用方式：`e10 api call <id> --input-json \'{"参数":"值"}\'`，查询参数用 `e10 api schema <id>`。');
  lines.push('');
  const groupNames = [...byGroup.keys()].sort();
  for (const g of groupNames) {
    const list = byGroup.get(g).sort((a, b) => a.id.localeCompare(b.id));
    lines.push(`## ${g}（${list.length}）`);
    lines.push('');
    lines.push('| id | 方法 | 路径 | 说明 |');
    lines.push('| --- | --- | --- | --- |');
    for (const op of list) {
      const t = (op.title || '').replace(/\|/g, '\\|');
      lines.push(`| \`${op.id}\` | ${op.method} | \`${op.path}\` | ${t} |`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

function main() {
  if (!fs.existsSync(DOC)) {
    console.error(`[build-catalog] 找不到接口文档：${DOC}`);
    process.exit(1);
  }
  const text = fs.readFileSync(DOC, 'utf8');
  const versionMatch = text.match(/版本：([\d.]+)/);
  const ops = parseDoc(text);

  // 校验：必填参数中应能看到认证参数（抽样提示，不阻断）
  const withoutAuth = ops.filter(
    (o) => !o.params.some((p) => /^(access_token|access_name|code)$/.test(p.name)),
  );

  const meta = {
    source: DOC,
    version: versionMatch ? versionMatch[1] : 'unknown',
    generatedAt: new Date().toISOString(),
    count: ops.length,
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, 'catalog.json'), JSON.stringify({ meta, operations: ops }, null, 2), 'utf8');
  fs.writeFileSync(path.join(OUT_DIR, 'INDEX.md'), buildIndex(ops, meta), 'utf8');

  const groups = new Map();
  for (const op of ops) groups.set(op.group, (groups.get(op.group) || 0) + 1);

  console.log(`[build-catalog] 解析接口 ${ops.length} 个`);
  console.log(`[build-catalog] 分组：${[...groups.entries()].map(([k, v]) => `${k}=${v}`).join(', ')}`);
  console.log(`[build-catalog] 无认证参数的接口 ${withoutAuth.length} 个（多为免登/回调类，属正常）`);
  console.log(`[build-catalog] 输出：${path.join(OUT_DIR, 'catalog.json')}`);
}

main();
