'use strict';

/**
 * e10 api —— 接口目录浏览与直接调用
 */

const fs = require('node:fs');
const path = require('node:path');
const { E10Error } = require('../errors');
const catalog = require('../catalog');
const store = require('../config');
const { out, json, table, printResult } = require('../output');
const envpack = require('./envpack');
const { flagStr, flagBool, flagInt } = require('../args');
const { OpenApiClient } = require('../client');
const confirm = require('./confirm');
const renderer = require('../render');

function setDeep(target, dottedKey, value) {
  const parts = dottedKey.split('.');
  let node = target;
  for (let i = 0; i < parts.length - 1; i += 1) {
    node[parts[i]] = node[parts[i]] || {};
    node = node[parts[i]];
  }
  node[parts[parts.length - 1]] = value;
}

/** 解析 --param k=v / --query k=v，支持 a.b.c 形式的嵌套键与 JSON 值 */
function parsePairs(values) {
  const result = {};
  const list = values === undefined ? [] : Array.isArray(values) ? values : [values];
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const idx = item.indexOf('=');
    if (idx < 0) throw new E10Error('usage', 'bad_param', `参数格式应为 k=v，收到：${item}`);
    const k = item.slice(0, idx).trim();
    const rawV = item.slice(idx + 1);
    let v = rawV;
    if (/^\s*[[{]/.test(rawV)) {
      try {
        v = JSON.parse(rawV);
      } catch {
        v = rawV;
      }
    } else if (rawV === 'true' || rawV === 'false') {
      v = rawV === 'true';
    } else if (/^-?\d+(\.\d+)?$/.test(rawV) && rawV.length < 16) {
      v = Number(rawV);
    }
    setDeep(result, k, v);
  }
  return result;
}

function readInput(flags) {
  let input = {};
  if (flags['input-json']) {
    const raw = flagStr(flags, 'input-json');
    try {
      input = JSON.parse(raw);
    } catch (e) {
      throw new E10Error('usage', 'bad_input_json', `--input-json 不是合法 JSON：${e.message}`);
    }
  } else if (flags.input) {
    const file = flagStr(flags, 'input');
    if (!fs.existsSync(file)) throw new E10Error('usage', 'file_not_found', `输入文件不存在：${file}`);
    const raw = fs.readFileSync(file, 'utf8');
    try {
      input = JSON.parse(raw);
    } catch (e) {
      throw new E10Error('usage', 'bad_input_file', `输入文件不是合法 JSON：${e.message}`);
    }
  }
  return { ...input, ...parsePairs(flags.param) };
}

function list(positional, flags) {
  const group = flagStr(flags, 'group');
  const search = flagStr(flags, 'search', positional[0]);
  const limit = flagInt(flags, 'limit', 80);
  const { total, items } = catalog.list({ group, search, limit });
  if (flagBool(flags, 'json')) {
    return json({ total, items: items.map(catalog.brief) });
  }
  out(`共 ${total} 个接口${group ? `（分组 ${group}）` : ''}${search ? `，关键词「${search}」` : ''}，显示前 ${items.length} 个：`);
  out('');
  out(
    table(
      items.map((op) => [op.id, op.method, op.path, op.title]),
      ['id', '方法', '路径', '说明'],
    ),
  );
  if (total > items.length) out(`\n（还有 ${total - items.length} 个，可加 --limit 或 --group/--search 收窄）`);
}

function groups() {
  const rows = catalog.groups().map(([g, n]) => [g, String(n)]);
  out(table(rows, ['分组', '接口数']));
}

function schema(positional, flags) {
  const op = catalog.resolve(positional[0]);
  const payload = {
    id: op.id,
    title: op.title,
    domain: op.domain,
    group: op.group,
    method: op.method,
    path: op.path,
    summary: op.summary,
    notes: op.notes,
    params: op.params,
    subParams: op.subParams,
  };
  if (flagBool(flags, 'json')) return json(payload);

  out(`${op.title}　[${op.id}]`);
  out(`${op.method} ${op.path}${op.methodNote ? `（${op.methodNote}）` : ''}`);
  if (op.summary) out(`说明：${op.summary}`);
  if (op.notes.length) {
    out('备注：');
    for (const n of op.notes) out(`  - ${n}`);
  }
  out('');
  const rows = op.params
    .filter((p) => !['access_token', 'access_name', 'access_pwd', 'secret_key', 'corpid'].includes(p.name))
    .map((p) => [p.name, p.required ? '是' : '', p.type, p.desc.slice(0, 90)]);
  out(table(rows, ['参数', '必填', '类型', '说明']));
  for (const sub of op.subParams) {
    out('');
    out(`${sub.caption}：`);
    out(
      table(
        sub.params.map((p) => [p.name, p.required ? '是' : '', p.type, p.desc.slice(0, 90)]),
        ['参数', '必填', '类型', '说明'],
      ),
    );
  }
  const nested = op.params.filter((p) => p.name.includes('.'));
  if (nested.length) {
    out('');
    out('注意：参数名中带「.」的是嵌套结构字段，请用 --input-json 传嵌套 JSON。');
  }
  out('');
  out(`调用示例：e10 api call ${op.id} --input-json '{"${op.params.find((p) => p.required && !/access_token/.test(p.name))?.name || 'key'}":"value"}'`);
}

/** 解析调用上下文：profile / 身份 / 当前 userid，prepare 与 apply 共用 */
function resolveContext(flags) {
  const profile = store.getProfile(flagStr(flags, 'profile'));
  const as = flagStr(flags, 'as');
  if (as) profile.as = as;
  let userId = '';
  try {
    const hit = new OpenApiClient(profile).resolveIdentity();
    userId = hit ? String(hit.userId || '') : '';
  } catch {
    /* 无身份的写操作允许 prepare，apply 时由 CLI 再校验 */
  }
  return {
    profile,
    userId,
    authIn: flagStr(flags, 'auth-in', 'query'),
    extraQuery: parsePairs(flags.query),
    descriptor: {
      profile: profile.name,
      baseUrl: profile.baseUrl,
      userId,
    },
  };
}

/**
 * 判断一个 operation 是否写操作（需要两段式确认）。
 *
 * E10 开放平台大量只读接口也是 POST（org.tree / workflow.todoCount / 各类 query），
 * 所以不能按 HTTP 方法判定。采用「明确写动词」白名单：只有 id 或标题里出现
 * 写动作词才要求 prepare → apply，其余一律按只读处理。
 * 保守起见，这样宁可漏拦（少数写接口）也不误拦（大量查询接口）。
 */
const WRITE_HINTS = /(^|[._])(approve|reject|withdraw|delete|remove|submit|create|update|save|send|sync|trigger|assign|transfer|audit|sign|cancel|close|import|upload|add|edit|modify|set|bind|unbind|push|publish|start|stop|disable|enable)([._]|$)|同意|退回|撤回|删除|提交|创建|新增|修改|保存|发送|同步|上传|导入|发起|审批|签署|取消|关闭|转移|指派|发布|启用|停用/i;

function isWriteOperation(op) {
  const text = `${op.id || ''} ${op.title || ''}`;
  return WRITE_HINTS.test(text);
}

/**
 * e10 api prepare <id> —— 生成写操作的预览与 continuation，不发送真实请求。
 */
async function prepare(positional, flags) {
  envpack.assertReady(flagStr(flags, 'profile'), flags);
  const op = catalog.resolve(positional[0]);
  const input = readInput(flags);
  const ctx = resolveContext(flags);

  const dry = await new OpenApiClient(ctx.profile).call(op, input, {
    authIn: ctx.authIn,
    extraQuery: ctx.extraQuery,
    dryRun: true,
  });

  const issued = confirm.issue({
    operation: op.id,
    input,
    context: {
      baseUrl: ctx.descriptor.baseUrl,
      profile: ctx.descriptor.profile,
      userId: ctx.descriptor.userId,
    },
    ttlSeconds: flagInt(flags, 'ttl', confirm.DEFAULT_TTL_SECONDS),
  });

  const payload = {
    ok: true,
    operation: { id: op.id, title: op.title, method: op.method, path: op.path },
    preview: {
      target: ctx.descriptor,
      changes: input,
      request: dry.request,
      write: isWriteOperation(op),
    },
    continuation: issued.token,
    expiresAt: new Date(issued.expiresAt).toISOString(),
    expiresInSeconds: issued.expiresInSeconds,
    workflow: {
      state: 'AWAITING_CONFIRMATION',
      next: `e10 api apply --continuation <continuation> --yes`,
    },
  };
  json(payload);
}

/**
 * e10 api apply --continuation <token> --yes —— 校验后执行真实调用。
 */
async function apply(positional, flags) {
  envpack.assertReady(flagStr(flags, 'profile'), flags);
  if (!flagBool(flags, 'yes')) {
    throw new E10Error('usage', 'confirmation_required', '写操作需要 --yes 显式确认', {
      hint: '先执行 e10 api prepare 查看 preview，确认后再带 continuation 与 --yes 执行',
    });
  }
  const op = catalog.resolve(positional[0]);
  const input = readInput(flags);
  const ctx = resolveContext(flags);
  const token = flagStr(flags, 'continuation');

  confirm.verify(token, {
    operation: op.id,
    input,
    context: {
      baseUrl: ctx.descriptor.baseUrl,
      profile: ctx.descriptor.profile,
      userId: ctx.descriptor.userId,
    },
  });

  const client = new OpenApiClient(ctx.profile);
  const result = await client.call(op, input, {
    authIn: ctx.authIn,
    extraQuery: ctx.extraQuery,
  });
  emitResult(result, flags, { extra: { confirmed: true } });
}

/**
 * 统一输出：附加 renderMarkdown；大结果落盘返回 refId + 摘要。
 */
function emitResult(result, flags, { extra = {} } = {}) {
  const rendered = renderer.render(result.operation?.id, result.data);
  const enriched = { ...result, ...extra };
  if (rendered) enriched.renderMarkdown = rendered;

  // 大结果（--max-bytes）落盘，返回 refId 与摘要，避免长 JSON 进入上下文
  const maxBytes = flagInt(flags, 'max-bytes', 0);
  if (maxBytes > 0 && result.data) {
    const raw = JSON.stringify(result.data);
    if (Buffer.byteLength(raw, 'utf8') > maxBytes) {
      const dir = path.join(require('node:os').homedir(), '.e10-mcp', 'results');
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      const refId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      const file = path.join(dir, `${refId}.json`);
      fs.writeFileSync(file, raw, { mode: 0o600 });
      enriched.data = { refId, savedTo: file, size: Buffer.byteLength(raw, 'utf8') };
      enriched.renderMarkdown = rendered
        ? `${rendered}\n\n（完整结果已保存，refId：${refId}）`
        : `结果较大已保存，refId：${refId}，路径：${file}`;
    }
  }
  printResult(enriched, { asJson: flagBool(flags, 'json') });
}

async function call(positional, flags) {
  envpack.assertReady(flagStr(flags, 'profile'), flags);
  // 写操作必须走 prepare → apply，不允许直接调用
  const ref = positional[0];
  const op = catalog.resolve(ref);
  if (isWriteOperation(op) && !flagBool(flags, 'dry-run') && !flagBool(flags, 'allow-direct-write')) {
    throw new E10Error('usage', 'confirmation_required', '写操作必须通过 prepare → apply 执行', {
      hint: `先执行：e10 api prepare ${op.id} <入参>，确认 preview 后再 apply`,
    });
  }

  const input = readInput(flags);
  const profile = store.getProfile(flagStr(flags, 'profile'));
  const as = flagStr(flags, 'as');
  if (as) profile.as = as;
  const client = new OpenApiClient(profile);
  const authIn = flagStr(flags, 'auth-in', 'query');
  const extraQuery = parsePairs(flags.query);

  // 文件上传：--file 字段名=@本地路径
  if (flags.file) {
    const spec = flagStr(flags, 'file');
    const m = spec.match(/^([\w.-]+)?=?@?(.+)$/);
    const fieldName = m && m[1] ? m[1] : 'file';
    const filePath = m ? m[2] : spec;
    const result = await client.upload(op.path, { file: filePath, fields: input, fieldName });
    return printResult({ ok: true, operation: { id: op.id, method: op.method, path: op.path }, data: result.data }, {
      asJson: flagBool(flags, 'json'),
    });
  }

  const result = await client.call(op, input, {
    authIn,
    extraQuery,
    dryRun: flagBool(flags, 'dry-run'),
  });

  if (flagBool(flags, 'dry-run')) {
    out('请求预览（未发送）：');
    json(result.request);
    return;
  }

  const output = flagStr(flags, 'output');
  if (output) {
    fs.mkdirSync(path.dirname(path.resolve(output)), { recursive: true });
    fs.writeFileSync(output, JSON.stringify(result.data, null, 2), 'utf8');
    if (!flagBool(flags, 'json')) out(`✓ 已保存响应到 ${output}`);
    else json({ ok: true, savedTo: path.resolve(output) });
    return;
  }

  emitResult(result, flags);
}

module.exports = { list, groups, schema, call, prepare, apply, parsePairs };
