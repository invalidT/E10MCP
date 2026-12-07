#!/usr/bin/env node
/**
 * install.mjs —— 安装助手
 *
 *   node install.mjs                 把 skills 复制到 ~/.workbuddy/skills
 *   node install.mjs --target <dir>  指定 skills 目标目录
 *   node install.mjs --force         覆盖已存在的技能
 *   node install.mjs --check         只检查环境，不改动文件
 *
 * CLI 本身用 npm link / npm install -g . 安装，本脚本不处理。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import url from 'node:url';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const SKILLS_SRC = path.join(__dirname, 'skills');

const argv = process.argv.slice(2);
const argOf = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : null;
};
const has = (name) => argv.includes(name);

const target = argOf('--target') || path.join(os.homedir(), '.workbuddy', 'skills');
const force = has('--force');
const checkOnly = has('--check');

const skills = fs.readdirSync(SKILLS_SRC, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);

function copyDir(src, dest, { overwrite }) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(s, d, { overwrite });
    } else if (overwrite || !fs.existsSync(d)) {
      fs.copyFileSync(s, d);
    }
  }
}

console.log(`源技能目录：${SKILLS_SRC}`);
console.log(`目标目录：${target}`);
console.log(`共 ${skills.length} 个技能：${skills.join('、')}`);

if (checkOnly) {
  const missing = skills.filter((s) => !fs.existsSync(path.join(target, s)));
  console.log(missing.length ? `未安装：${missing.join('、')}` : '全部已安装');
  process.exit(0);
}

let installed = 0;
let skipped = 0;
for (const name of skills) {
  const dest = path.join(target, name);
  if (fs.existsSync(dest) && !force) {
    skipped += 1;
    console.log(`  跳过 ${name}（已存在，加 --force 覆盖）`);
    continue;
  }
  copyDir(path.join(SKILLS_SRC, name), dest, { overwrite: force });
  installed += 1;
  console.log(`  ✓ ${name}`);
}

console.log(`\n完成：安装 ${installed} 个，跳过 ${skipped} 个`);
console.log('CLI 安装：在本目录执行 `npm link`（或 `npm install -g .`），然后 `e10 --version` 验证。');
