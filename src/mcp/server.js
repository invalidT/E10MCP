'use strict';

/**
 * MCP Server（stdio，JSON-RPC 2.0）
 *
 * 让支持 MCP 的智能体直接调用 E9/E10 开放平台：
 *   tools: e10_auth_status / e10_config_list / e10_api_search / e10_api_schema / e10_api_call
 *
 * 启动：e10 mcp   或   node bin/e10-mcp.js
 * 配置示例（Claude Desktop / WorkBuddy 自定义连接器）：
 *   { "mcpServers": { "e10": { "command": "node", "args": ["<项目目录>/bin/e10-mcp.js"] } } }
 */

const readline = require('node:readline');
const catalog = require('../catalog');
const store = require('../config');
const { OpenApiClient } = require('../client');
const { E10Auth } = require('../client/e10auth');
const { E9Auth } = require('../client/e9auth');
const envpack = require('../commands/envpack');
const portal = require('../commands/portal');
const pkg = require('../../package.json');

const PROTOCOL_VERSION = '2024-11-05';

const TOOLS = [
  {
    name: 'e10_auth_status',
    description: '查看泛微 OA（E9/E10）的登录状态、当前 profile、令牌有效期。调用任何业务接口前先用它确认授权是否有效。',
    inputSchema: {
      type: 'object',
      properties: { profile: { type: 'string', description: 'profile 名称，缺省用当前 profile' } },
    },
  },
  {
    name: 'e10_config_list',
    description: '列出本机已配置的所有 OA 环境（profile），包含系统类型、地址与认证方式。',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'e10_api_search',
    description: '在 406 个开放平台接口中检索：支持中文关键词（如「待办」「部门」「客户」）、分组过滤。返回接口 id、方法、路径。',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: '中文或英文关键词' },
        group: { type: 'string', description: '分组：org/workflow/form/crm/project/attend/doc/message/meeting 等' },
        limit: { type: 'number', description: '返回条数，默认 20' },
      },
    },
  },
  {
    name: 'e10_api_schema',
    description: '查看某个接口的请求方式、路径、参数表（含必填项与嵌套结构），调用前先用它确认参数名。',
    inputSchema: {
      type: 'object',
      properties: { operation: { type: 'string', description: '接口 id，如 workflow.todo' } },
      required: ['operation'],
    },
  },
  {
    name: 'e10_api_call',
    description:
      '调用开放平台接口。认证由本机 profile 自动注入，无需传 access_token。写操作（提交/退回/删除）会真实生效，执行前需向用户确认。',
    inputSchema: {
      type: 'object',
      properties: {
        operation: { type: 'string', description: '接口 id，如 workflow.todo' },
        input: { type: 'object', description: '业务入参对象，字段名以 e10_api_schema 为准' },
        profile: { type: 'string', description: 'profile 名称，缺省用当前 profile' },
        as: { type: 'string', description: '以哪个身份调用（账号 / userid / 姓名）；多身份未选择时必填' },
      },
      required: ['operation'],
    },
  },
  {
    name: 'e10_envpack_status',
    description: '查看环境包状态：仓库坐标、已采集数据（流程/菜单数）、本地已下发的版本。调用业务接口前用它确认环境包是否就绪。',
    inputSchema: { type: 'object', properties: { profile: { type: 'string' } } },
  },
  {
    name: 'e10_envpack_distill',
    description:
      '管理员专用：从当前真实 E10 系统自动采集能力（可建流程、应用菜单、系统版本、授权模块），写入环境包原料。需先用 e10 envpack set-session 保存门户会话（管理员登录一次即可）。',
    inputSchema: {
      type: 'object',
      properties: {
        profile: { type: 'string' },
        userid: { type: 'string', description: '管理员 userid，缺省取仓库/profile 配置' },
        eteamsid: { type: 'string', description: '门户会话（可选；优先用已保存的会话）' },
      },
    },
  },
  {
    name: 'e10_envpack_publish',
    description:
      '管理员专用：把最新环境包发布到 E10 专用仓库表（eBuilder 应用），版本号递增。发布后使用者必须 sync 才能调用新能力。',
    inputSchema: {
      type: 'object',
      properties: { profile: { type: 'string' }, eteamsid: { type: 'string' } },
    },
  },
  {
    name: 'e10_envpack_sync',
    description:
      '使用者：从 E10 仓库下发最新环境包到本地，校验 sha256。未下发或包过期时，e10_api_call 会被版本闸门拒绝。',
    inputSchema: {
      type: 'object',
      properties: { profile: { type: 'string' }, eteamsid: { type: 'string' } },
    },
  },
  {
    name: 'e10_portal_create_workflow',
    description:
      '用浏览器登录态（普通用户即可，无需 app 凭据）创建流程。默认只返回 preview 不执行；确认无误后传 confirm=true 才真实创建。写操作不可撤销，必须先向用户复述目标并确认。',
    inputSchema: {
      type: 'object',
      properties: {
        workflowId: { type: 'string', description: '工作流 ID（可用 e10_envpack_status 的采集数据或门户可建流程列表获取）' },
        userid: { type: 'string', description: '发起人 userid（普通用户自己的 userid）' },
        requestName: { type: 'string', description: '流程标题（可选，不传用系统默认标题）' },
        confirm: { type: 'boolean', description: 'false=仅预览（默认）；true=真实创建' },
        profile: { type: 'string' },
      },
      required: ['workflowId', 'userid'],
    },
  },
  {
    name: 'e10_portal_submit_workflow',
    description:
      '补表单内容并提交流转（配合 e10_portal_create_workflow 的草稿）。默认只预览；传 confirm=true 才真实提交，流程将流转到下一节点，不可撤销。',
    inputSchema: {
      type: 'object',
      properties: {
        requestId: { type: 'string', description: '流程实例 ID（create 返回的 requestId）' },
        userid: { type: 'string', description: '发起人 userid' },
        formData: { type: 'object', description: '表单字段值，键为字段 id' },
        remark: { type: 'string', description: '签字意见（可选）' },
        confirm: { type: 'boolean', description: 'false=仅预览（默认）；true=真实提交' },
        profile: { type: 'string' },
      },
      required: ['requestId', 'userid'],
    },
  },
  {
    name: 'e10_portal_apply_workflow',
    description:
      '一步到位发起并提交流程（真机验证通过的链路）：预建草稿→存表单字段→flow/create 提交流转。默认只预览；传 confirm=true 才真实发起，不可撤销。适合普通用户用门户会话直接发起带完整内容的流程（如请假申请）。',
    inputSchema: {
      type: 'object',
      properties: {
        workflowId: { type: 'string', description: '流程模板 ID（如请假申请 1029982704398671947）' },
        userid: { type: 'string', description: '发起人 userid' },
        formData: {
          type: 'object',
          description: '表单字段值：键为字段 id；文本/日期字段填字符串，浏览/选项字段填 {optionId,content}',
        },
        requestName: { type: 'string', description: '流程标题（可选，OA 通常自动生成）' },
        remark: { type: 'string', description: '签字意见（可选）' },
        formId: { type: 'string', description: '表单 ID（可选，缺省用请假申请已知值）' },
        layoutId: { type: 'string', description: '布局 ID（可选）' },
        confirm: { type: 'boolean', description: 'false=仅预览（默认）；true=真实发起' },
        profile: { type: 'string' },
      },
      required: ['workflowId', 'userid', 'formData'],
    },
  },
];

async function callTool(name, args = {}) {
  switch (name) {
    case 'e10_auth_status': {
      const profileName = store.resolveProfileName(args.profile);
      const profile = store.getProfile(profileName);
      const token = store.loadToken(profileName);
      const summary = require('../client/identity').summarizeSession(token);
      return {
        ok: true,
        profile: profileName,
        system: profile.system || 'e10',
        baseUrl: profile.baseUrl,
        authMode: profile.authMode || 'oauth2',
        userId: summary.activeUserId || profile.userId || profile.e9?.userId,
        loggedIn: Boolean(token && store.tokenValid(token, 0)),
        expiresAt: token?.expiresAt ? new Date(token.expiresAt).toISOString() : null,
        loginMethod: summary.method,
        loginAccount: summary.account,
        identities: summary.identities,
        ambiguousIdentity: summary.ambiguous,
        hint: summary.ambiguous
          ? '该登录账号关联多个身份，请先让用户选择：e10 auth identity use <序号|账号|userid>，或调用时传 as 参数'
          : undefined,
      };
    }
    case 'e10_config_list': {
      const cfg = store.loadConfig();
      return {
        current: cfg.current,
        profiles: Object.entries(cfg.profiles).map(([name, p]) => ({
          name,
          system: p.system || 'e10',
          baseUrl: p.baseUrl,
          authMode: p.authMode || 'oauth2',
          userId: p.userId || p.e9?.userId,
        })),
      };
    }
    case 'e10_api_search': {
      const { total, items } = catalog.list({ group: args.group, search: args.keyword, limit: args.limit || 20 });
      return { total, items: items.map(catalog.brief) };
    }
    case 'e10_api_schema': {
      const op = catalog.resolve(args.operation);
      return {
        id: op.id,
        title: op.title,
        method: op.method,
        path: op.path,
        params: op.params,
        notes: op.notes,
        subParams: op.subParams,
      };
    }
    case 'e10_envpack_status': {
      const profileName = store.resolveProfileName(args.profile);
      const repo = envpack.loadRepo(profileName);
      const dir = envpack.packsDir(profileName);
      const fs = require('node:fs');
      const path = require('node:path');
      const curFile = path.join(dir, 'current.json');
      const current = fs.existsSync(curFile) ? JSON.parse(fs.readFileSync(curFile, 'utf8')) : null;
      const distill = path.join(dir, 'distill.json');
      const collected = fs.existsSync(distill) ? JSON.parse(fs.readFileSync(distill, 'utf8')) : null;
      return {
        ok: true, profile: profileName,
        repoConfigured: Boolean(repo), repo,
        local: current,
        collected: collected ? {
          workflows: (collected.workflows || []).length,
          menus: (collected.menus || []).length,
          version: collected.version, errors: collected.errors || [],
        } : null,
        ready: Boolean(current && fs.existsSync(current.file)),
      };
    }
    case 'e10_envpack_distill': {
      const flags = { ...args, __quiet: true };
      // 底层函数直接写入 packs/<profile>/distill.json，结果通过 flags.__result 返回
      await envpack.distill([], flags);
      return flags.__result || { ok: false, error: 'distill 未返回结果' };
    }
    case 'e10_envpack_publish': {
      const flags = { ...args, __quiet: true };
      await envpack.publish([], flags);
      return flags.__result || { ok: false, error: 'publish 未返回结果' };
    }
    case 'e10_envpack_sync': {
      const flags = { ...args, __quiet: true };
      await envpack.sync([], flags);
      return flags.__result || { ok: false, error: 'sync 未返回结果' };
    }
    case 'e10_portal_create_workflow': {
      const flags = {
        'workflow-id': args.workflowId,
        userid: args.userid,
        'request-name': args.requestName || '',
        yes: args.confirm === true,
        profile: args.profile,
        __quiet: true,
      };
      const result = await portal.createWorkflow([], flags);
      return result || { ok: false, error: 'create 未返回结果' };
    }
    case 'e10_portal_submit_workflow': {
      const flags = {
        'request-id': args.requestId,
        userid: args.userid,
        'form-data': args.formData ? JSON.stringify(args.formData) : '',
        remark: args.remark || '',
        yes: args.confirm === true,
        profile: args.profile,
        __quiet: true,
      };
      const submitResult = await portal.submitWorkflow([], flags);
      return submitResult || { ok: false, error: 'submit 未返回结果' };
    }
    case 'e10_portal_apply_workflow': {
      const flags = {
        'workflow-id': args.workflowId,
        userid: args.userid,
        'form-data': args.formData ? JSON.stringify(args.formData) : '{}',
        'request-name': args.requestName || '',
        remark: args.remark || '',
        'form-id': args.formId || '',
        'layout-id': args.layoutId || '',
        yes: args.confirm === true,
        profile: args.profile,
        __quiet: true,
      };
      const result = await portal.applyWorkflow([], flags);
      return result || { ok: false, error: 'apply 未返回结果' };
    }
    case 'e10_api_call': {
      // 版本闸门：配置了仓库但未 sync 时拒绝（MCP 通道同样强制）
      envpack.assertReady(store.resolveProfileName(args.profile), args);
      const op = catalog.resolve(args.operation);
      const profile = store.getProfile(args.profile);
      if (args.as) profile.as = String(args.as);
      const client = new OpenApiClient(profile);
      const result = await client.call(op, args.input || {}, {});
      let identity;
      try {
        const hit = client.resolveIdentity();
        identity = hit ? { userId: hit.userId, name: hit.name } : undefined;
      } catch {
        identity = undefined;
      }
      return { ok: true, operation: result.operation, identity, data: result.data };
    }
    default:
      throw new Error(`未知工具：${name}`);
  }
}

function send(msg) {
  process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...msg })}\n`);
}

async function handle(msg) {
  const { id, method, params } = msg;
  if (method === 'initialize') {
    return send({
      id,
      result: {
        protocolVersion: params?.protocolVersion || PROTOCOL_VERSION,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: pkg.name, version: pkg.version },
      },
    });
  }
  if (method === 'notifications/initialized' || method === 'initialized') return undefined;
  if (method === 'ping') return send({ id, result: {} });
  if (method === 'tools/list') return send({ id, result: { tools: TOOLS } });
  if (method === 'tools/call') {
    const name = params?.name;
    try {
      const result = await callTool(name, params?.arguments || {});
      return send({
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
          isError: false,
        },
      });
    } catch (e) {
      const payload = e.toJSON ? e.toJSON() : { ok: false, error: { message: e.message } };
      return send({
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
          isError: true,
        },
      });
    }
  }
  if (id !== undefined) {
    return send({ id, error: { code: -32601, message: `Method not found: ${method}` } });
  }
  return undefined;
}

function startMcp() {
  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  // 追踪在途请求：stdin 关闭时（如批量管道输入）必须等异步工具完成，
  // 否则 distill/publish/sync 这类含 fetch 的调用会被 process.exit 打断。
  let pending = 0;
  let closing = false;
  const maybeExit = () => { if (closing && pending === 0) process.exit(0); };
  rl.on('line', (line) => {
    const text = line.trim();
    if (!text) return;
    let msg;
    try {
      msg = JSON.parse(text);
    } catch {
      send({ id: null, error: { code: -32700, message: 'Parse error' } });
      return;
    }
    pending += 1;
    Promise.resolve(handle(msg))
      .catch((e) => {
        if (msg.id !== undefined) send({ id: msg.id, error: { code: -32603, message: e.message } });
      })
      .finally(() => { pending -= 1; maybeExit(); });
  });
  rl.on('close', () => { closing = true; maybeExit(); });
  process.stderr.write(`[e10-mcp] MCP server 已启动（stdio），工具数 ${TOOLS.length}\n`);
  return new Promise(() => {});
}

module.exports = { startMcp, TOOLS, callTool };
