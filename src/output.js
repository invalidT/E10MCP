'use strict';

/** 终端输出与表格格式化（纯文本，避免引入依赖） */

const { mask } = require('./config');

function out(text = '') {
  process.stdout.write(`${text}\n`);
}

function err(text = '') {
  process.stderr.write(`${text}\n`);
}

function json(data) {
  out(JSON.stringify(data, null, 2));
}

function pad(str, width) {
  const s = String(str ?? '');
  const len = [...s].reduce((n, ch) => n + (ch.charCodeAt(0) > 255 ? 2 : 1), 0);
  return s + ' '.repeat(Math.max(0, width - len));
}

/** 按显示宽度对齐的简单表格 */
function table(rows, headers) {
  if (!rows.length) return '';
  const widths = headers.map((h, i) =>
    Math.max(displayWidth(h.text ?? h), ...rows.slice(0, 200).map((r) => displayWidth(r[i] ?? ''))),
  );
  const line = (cells) => cells.map((c, i) => pad(c ?? '', widths[i])).join('  ').trimEnd();
  const out1 = [line(headers.map((h) => h.text ?? h)), line(widths.map((w) => '─'.repeat(w)))];
  for (const r of rows) out1.push(line(r));
  return out1.join('\n');
}

function displayWidth(s) {
  return [...String(s ?? '')].reduce((n, ch) => n + (ch.charCodeAt(0) > 255 ? 2 : 1), 0);
}

/** 打印调用结果：--json 输出完整 envelope，否则只输出 data */
function printResult(result, { asJson = false } = {}) {
  if (asJson) {
    json(result);
    return;
  }
  if (process.env.E10_VERBOSE) {
    err(`✓ ${result.operation.method} ${result.operation.path}（${result.operation.id}）`);
  }
  json(result.data);
}

function printError(e) {
  if (process.env.E10_JSON_ERRORS === '1') {
    err(JSON.stringify(e.toJSON ? e.toJSON() : { ok: false, error: { message: e.message } }, null, 2));
    return;
  }
  err(`✗ ${e.message}`);
  const extra = e.extra || {};
  if (extra.hint) err(`  提示：${extra.hint}`);
  if (Array.isArray(extra.candidates) && extra.candidates.length) {
    err('  候选：');
    for (const c of extra.candidates) {
      err(`    - ${c.id}（${c.method} ${c.path}）${c.title || ''}`);
    }
  }
  if (extra.errcode) err(`  errcode：${extra.errcode}`);
}

/** profile 展示时脱敏 */
function maskedProfile(profile, { reveal = false } = {}) {
  const clone = { ...profile };
  const secretFields = ['appSecret', 'accessPwd', 'accessToken', 'secretKey'];
  for (const f of secretFields) {
    if (!clone[f]) continue;
    clone[f] = reveal ? clone[f] : mask(clone[f]);
  }
  if (clone.e9?.spk && !reveal) clone.e9 = { ...clone.e9, spk: mask(clone.e9.spk) };
  if (clone.encrypt && !reveal) {
    clone.encrypt = { ...clone.encrypt };
    for (const f of ['key', 'privateKey', 'publicKey']) {
      if (clone.encrypt[f]) clone.encrypt[f] = mask(clone.encrypt[f]);
    }
  }
  return clone;
}

module.exports = { out, err, json, table, printResult, printError, maskedProfile, displayWidth };
