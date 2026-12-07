'use strict';

/**
 * Operation 目录：来自 catalog/catalog.json（由 tools/build-catalog.mjs 从官方接口文档生成）。
 * 支持用 id / 语义别名 / 路径 / 中文标题 定位接口。
 */

const path = require('node:path');
const fs = require('node:fs');
const { E10Error } = require('./errors');

const CATALOG_FILE = path.resolve(__dirname, '..', 'catalog', 'catalog.json');

let cache = null;

function load() {
  if (cache) return cache;
  if (!fs.existsSync(CATALOG_FILE)) {
    throw new E10Error('config', 'catalog_missing', `接口目录缺失：${CATALOG_FILE}，请先执行 npm run catalog`);
  }
  cache = JSON.parse(fs.readFileSync(CATALOG_FILE, 'utf8'));
  cache.byId = new Map(cache.operations.map((op) => [op.id, op]));
  return cache;
}

function meta() {
  return load().meta;
}

function all() {
  return load().operations;
}

function list({ group, search, limit } = {}) {
  let items = all();
  if (group) {
    const g = String(group).toLowerCase();
    items = items.filter((op) => op.group.toLowerCase() === g || op.domain.includes(group));
  }
  if (search) {
    const kw = String(search).toLowerCase();
    items = items.filter((op) =>
      [op.id, op.title, op.path, op.summary].filter(Boolean).some((v) => String(v).toLowerCase().includes(kw)),
    );
  }
  const total = items.length;
  if (limit && limit > 0) items = items.slice(0, limit);
  return { total, items };
}

function groups() {
  const map = new Map();
  for (const op of all()) map.set(op.group, (map.get(op.group) || 0) + 1);
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
}

/** 路径归一：去掉 {xxx} 占位、去掉 query、去掉尾部斜杠 */
function normalizePath(p) {
  return String(p || '')
    .split('?')[0]
    .replace(/^https?:\/\/[^/]+/, '')
    .replace(/[{}]/g, '')
    .replace(/\/+$/, '');
}

/**
 * 解析接口引用。
 * @param {string} ref id / 别名 / 路径 / 标题
 * @returns {object} operation
 */
function resolve(ref) {
  const c = load();
  const raw = String(ref || '').trim();
  if (!raw) {
    throw new E10Error('usage', 'operation_required', '缺少接口标识。用 `e10 api list --search 关键词` 查找，或 `e10 api call <id>` 调用。');
  }

  // 1. 精确 id / 别名
  if (c.byId.has(raw)) return c.byId.get(raw);
  const lower = raw.toLowerCase();
  const byLower = all().find((op) => op.id.toLowerCase() === lower);
  if (byLower) return byLower;

  // 2. 精确路径
  const np = normalizePath(raw);
  if (np.startsWith('/')) {
    const byPath = all().filter((op) => normalizePath(op.path) === np || op.paths.some((p) => normalizePath(p) === np));
    if (byPath.length === 1) return byPath[0];
    if (byPath.length > 1) {
      throw new E10Error('usage', 'ambiguous_operation', `路径「${raw}」对应多个接口，请用 id 指定`, {
        candidates: byPath.slice(0, 8).map(brief),
      });
    }
  }

  // 3. 标题精确匹配
  const byTitle = all().filter((op) => op.title === raw);
  if (byTitle.length === 1) return byTitle[0];

  // 4. 模糊匹配（id / 标题 / 路径包含）
  const fuzzy = all().filter(
    (op) =>
      op.title.includes(raw) ||
      op.id.toLowerCase().includes(lower) ||
      normalizePath(op.path).toLowerCase().includes(lower),
  );
  if (fuzzy.length === 1) return fuzzy[0];
  if (fuzzy.length > 1) {
    throw new E10Error('usage', 'ambiguous_operation', `「${raw}」匹配到 ${fuzzy.length} 个接口，请用更精确的 id`, {
      candidates: fuzzy.slice(0, 10).map(brief),
    });
  }

  throw new E10Error('usage', 'operation_not_found', `未找到接口「${raw}」`, {
    hint: '用 `e10 api list --search <关键词>` 搜索，例如：e10 api list --search 待办',
  });
}

function brief(op) {
  return {
    id: op.id,
    title: op.title,
    method: op.method,
    path: op.path,
    group: op.group,
  };
}

module.exports = { load, meta, all, list, groups, resolve, brief, normalizePath };
