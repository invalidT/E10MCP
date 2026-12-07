'use strict';

/**
 * MCP Server（stdio，JSON-RPC 2.0）
 *
 * 让支持 MCP 的智能体直接调用 E9/E10 开放平台：
 *   tools: e10_auth_status / e10_config_list / e10_api_search / e10_api_schema / e10_api_call
 *
 * 启动：e10 mcp   或   node bin/e10-mcp.js
 * 配置示例（Claude Desktop / WorkBuddy 自定义连接器）：
 *   { "mcpServers": { "e10": { "command": "node", "args": ["D:/公司文件/智能工具/E10_MCP/bin/e10-mcp.js"] } } }
 */

const readline = require('node:readline');
const catalog = require('../catalog');
const store = require('../config');
const { OpenApiClient } = require('../client');
const { E10Auth } = require('../client/e10auth');
const { E9Auth } = require('../client/e9auth');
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
    case 'e10_api_call': {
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
    Promise.resolve(handle(msg)).catch((e) => {
      if (msg.id !== undefined) send({ id: msg.id, error: { code: -32603, message: e.message } });
    });
  });
  rl.on('close', () => process.exit(0));
  process.stderr.write(`[e10-mcp] MCP server 已启动（stdio），工具数 ${TOOLS.length}\n`);
  return new Promise(() => {});
}

module.exports = { startMcp, TOOLS, callTool };
