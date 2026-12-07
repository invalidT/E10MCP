'use strict';

/**
 * e10 memory —— 业务语义记忆（按 profile 隔离）
 *
 * 存的是"越用越懂客户 OA"的语义：业务别名 → operation/workflow id、
 * 字段含义、选项值含义、常用身份。不存任何凭据。
 * 全部本地规则抽取，零第三方依赖。
 */

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { E10Error } = require('../errors');
const { flagStr, flagBool } = require('../args');
const store = require('../config');
const { json, out } = require('../output');

function configHome() {
  const home = process.env.E10_MCP_HOME
    ? path.resolve(process.env.E10_MCP_HOME)
    : path.join(os.homedir(), '.e10-mcp');
  if (!fs.existsSync(home)) fs.mkdirSync(home, { recursive: true, mode: 0o700 });
  return home;
}

function memoryFile(profile) {
  const dir = path.join(configHome(), 'memory');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  return path.join(dir, `${profile || 'default'}.json`);
}

function emptyMemory(profile) {
  return {
    profile,
    updatedAt: null,
    oaVersion: '',
    identity: {},
    aliases: {},      // 业务别名 -> { operation, id, name }
    fields: {},       // 字段名 -> { meaning, values: {} }
    notes: [],
  };
}

function load(profile) {
  const file = memoryFile(profile);
  if (!fs.existsSync(file)) return emptyMemory(profile);
  try {
    return { ...emptyMemory(profile), ...JSON.parse(fs.readFileSync(file, 'utf8')) };
  } catch (e) {
    throw new E10Error('config', 'memory_corrupt', `记忆文件损坏：${e.message}`);
  }
}

function save(profile, data) {
  const file = memoryFile(profile);
  const merged = { ...emptyMemory(profile), ...data, profile, updatedAt: new Date().toISOString() };
  fs.writeFileSync(file, JSON.stringify(merged, null, 2), { mode: 0o600 });
  return merged;
}

function resolveProfile(flags) {
  return flagStr(flags, 'profile') || store.loadConfig().current || 'default';
}

/** e10 memory get —— 读取当前记忆（任务入口） */
function get(positional, flags) {
  const profile = resolveProfile(flags);
  const mem = load(profile);
  if (flagBool(flags, 'json')) {
    return json({ ok: true, profile, ...mem });
  }
  out(`记忆环境：${profile}`);
  if (mem.oaVersion) out(`OA 版本：${mem.oaVersion}`);
  if (mem.identity && Object.keys(mem.identity).length) {
    out(`当前身份：${mem.identity.name || ''}（${mem.identity.userId || ''}）`);
  }
  const aliasKeys = Object.keys(mem.aliases || {});
  out(`业务别名：${aliasKeys.length ? aliasKeys.join('、') : '（无）'}`);
  const fieldKeys = Object.keys(mem.fields || {});
  out(`字段语义：${fieldKeys.length ? fieldKeys.join('、') : '（无）'}`);
  if (mem.updatedAt) out(`更新于：${mem.updatedAt}`);
}

/** e10 memory set —— 手工写入一条记忆 */
function set(positional, flags) {
  const profile = resolveProfile(flags);
  const key = positional[0];
  const value = positional[1] || flagStr(flags, 'value');
  if (!key || value === undefined) {
    throw new E10Error('usage', 'memory_key_value_required', '用法：e10 memory set <key> <value>');
  }
  const mem = load(profile);
  const kind = flagStr(flags, 'kind', 'note');
  if (kind === 'alias') {
    let parsed;
    try { parsed = typeof value === 'string' ? JSON.parse(value) : value; } catch { parsed = { name: value }; }
    mem.aliases[key] = parsed;
  } else if (kind === 'field') {
    let parsed;
    try { parsed = typeof value === 'string' ? JSON.parse(value) : value; } catch { parsed = { meaning: value }; }
    mem.fields[key] = parsed;
  } else if (kind === 'version') {
    mem.oaVersion = String(value);
  } else {
    mem.notes.push({ key, value: String(value), at: new Date().toISOString() });
  }
  const saved = save(profile, mem);
  json({ ok: true, profile, key, kind, savedAt: saved.updatedAt });
}

/**
 * 从消息列表里抽取语义事实（本地规则，不调用大模型）。
 * 只认高置信模式：别名=工作流、字段=含义、选项=值。
 */
function extractFacts(msgList) {
  const facts = [];
  const text = (msgList || [])
    .map((m) => m && (m.msgValue || m.value || m.content || ''))
    .filter(Boolean)
    .join('\n');

  // 模式1：业务别名「X」= 工作流「Y」，workflowId=123
  // 支持引号包裹或纯文本，到逗号/句号为界；workflowId 单独捕获
  const aliasRe = /(?:业务别名|简称|别名)\s*[「"'“]?([^」"'”=，,。\n]{1,20})[」"'”]?\s*(?:是|等于|=|→|->)\s*(?:工作流\s*)?[「"'“]?([^」"'”，,。\n]{1,40})?(?:[」"'”])?(?:[，,]?\s*workflowId\s*[=:]\s*(\d+))?/g;
  let m;
  while ((m = aliasRe.exec(text)) !== null) {
    const name = (m[2] || '').trim();
    if (!name) continue;
    facts.push({ kind: 'alias', key: m[1].trim(), value: { name, ...(m[3] ? { id: m[3] } : {}) } });
  }

  // 模式2：字段 XXX 的含义是 YYY / 字段 XXX 表示 YYY
  const fieldRe = /(?:字段)\s*[「"'“]?([A-Za-z_][A-Za-z0-9_.-]{0,30})[」"'”]?\s*(?:的含义是|的含义|表示|指的是|指|是|=)\s*([^，,。；;\n]{1,60})/g;
  while ((m = fieldRe.exec(text)) !== null) {
    facts.push({ kind: 'field', key: m[1].trim(), value: { meaning: m[2].trim() } });
  }

  // 模式3：选项字段 XXX 的选项值 YYY 表示 ZZZ
  const optRe = /选项(?:字段)?\s*[「"']?([^」"'=，。\n]{1,20})[」"']?\s*(?:的)?选项值?\s*[「"']?([^」"'=，。\n]{1,30})[」"']?\s*(?:表示|是|指|=)\s*([^。\n]{1,40})/g;
  while ((m = optRe.exec(text)) !== null) {
    facts.push({ kind: 'fieldValue', key: m[1].trim(), value: { option: m[2].trim(), meaning: m[3].trim() } });
  }

  return facts;
}

/** e10 memory extract —— 从对话抽取并保存语义事实 */
function extract(positional, flags) {
  const profile = resolveProfile(flags);
  let msgList;
  const inline = flagStr(flags, 'msg-list');
  if (inline) {
    try { msgList = JSON.parse(inline); } catch {
      throw new E10Error('usage', 'bad_msg_list', '--msg-list 不是合法 JSON');
    }
  } else if (flags.input) {
    const file = flagStr(flags, 'input');
    if (!fs.existsSync(file)) throw new E10Error('usage', 'file_not_found', `文件不存在：${file}`);
    msgList = JSON.parse(fs.readFileSync(file, 'utf8'));
  } else {
    throw new E10Error('usage', 'msg_list_required', '请提供 --msg-list 的 JSON 或 --input 文件');
  }

  const facts = extractFacts(msgList);
  const mem = load(profile);
  for (const f of facts) {
    if (!f.key) continue;
    if (f.kind === 'alias') mem.aliases[f.key] = f.value;
    else if (f.kind === 'field') mem.fields[f.key] = { ...(mem.fields[f.key] || {}), ...f.value };
    else if (f.kind === 'fieldValue') {
      const cur = mem.fields[f.key] || { values: {} };
      cur.values = cur.values || {};
      cur.values[f.value.option] = f.value.meaning;
      mem.fields[f.key] = cur;
    }
  }
  if (facts.length) save(profile, mem);
  json({ ok: true, profile, saved: facts.length > 0, facts });
}

module.exports = { get, set, extract, load, save, extractFacts };
