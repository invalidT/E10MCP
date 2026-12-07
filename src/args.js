'use strict';

/**
 * 轻量参数解析：支持 --flag value / --flag=value / 布尔开关 / 重复参数
 * 例：e10 api call workflow.todo --input-json '{"pageNo":1}' --json
 */

/**
 * 已知的布尔开关：后面紧跟子命令时不能被吃成值。
 * 例：e10 --json auth status（--json 后面是子命令 auth，不是值）
 * 但 e10 --is-connector true 这种显式 true/false 仍按值解析。
 */
const BOOLEAN_FLAGS = new Set([
  'json',
  'quiet',
  'check',
  'force',
  'all',
  'reveal',
  'yes',
  'y',
  'help',
  'version',
  'dry-run',
  'direct',
  'verbose',
  'debug',
  'open',
  'no-open',
  'is-connector',
  'insecure',
  'pretty',
]);

const BOOL_VALUES = /^(true|false|0|1|yes|no|on|off)$/i;

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  const raw = [...argv];

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--') {
      positional.push(...argv.slice(i + 1));
      break;
    }
    if (token.startsWith('--') && token.length > 2) {
      let name = token.slice(2);
      let value;
      const eq = name.indexOf('=');
      if (eq > 0) {
        value = name.slice(eq + 1);
        name = name.slice(0, eq);
      } else {
        const next = argv[i + 1];
        // 只有形如 --flag / --flag=value 才视为下一个选项；'-----BEGIN' 这类值仍按值处理
        const looksLikeFlag = next !== undefined && /^--[A-Za-z0-9][\w.-]*(=|$)/.test(next);
        const isBoolValue = next !== undefined && !looksLikeFlag && BOOL_VALUES.test(next);
        if (BOOLEAN_FLAGS.has(name)) {
          if (isBoolValue) {
            value = next;
            i += 1;
          } else {
            value = true;
          }
        } else if (next !== undefined && !looksLikeFlag) {
          value = next;
          i += 1;
        } else {
          value = true;
        }
      }
      if (Object.prototype.hasOwnProperty.call(flags, name)) {
        const prev = flags[name];
        flags[name] = Array.isArray(prev) ? [...prev, value] : [prev, value];
      } else {
        flags[name] = value;
      }
      continue;
    }
    if (token.startsWith('-') && token.length === 2) {
      // 短选项统一转为长选项，-j 等价 --json
      flags[token.slice(1)] = true;
      continue;
    }
    positional.push(token);
  }

  return { positional, flags, raw };
}

function flagStr(flags, name, fallback) {
  const v = flags[name];
  if (v === undefined || v === true || v === false) return fallback;
  if (Array.isArray(v)) return String(v[v.length - 1]);
  return String(v);
}

function flagBool(flags, name) {
  const v = flags[name];
  if (v === undefined) return false;
  if (v === true) return true;
  if (v === false) return false;
  return !/^(0|false|no|off)$/i.test(String(v));
}

function flagInt(flags, name, fallback) {
  const s = flagStr(flags, name);
  if (s === undefined) return fallback;
  const n = Number.parseInt(s, 10);
  return Number.isFinite(n) ? n : fallback;
}

module.exports = { parseArgs, flagStr, flagBool, flagInt };
