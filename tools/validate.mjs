#!/usr/bin/env node
/**
 * validate.mjs —— 交付物一致性检查
 *
 * 1. 每个 SKILL.md 的 frontmatter 是否完整、name 是否与目录同名
 * 2. 文档里出现的 operation id 是否真实存在于 catalog
 * 3. 文档里引用的 reference 文件是否存在
 * 4. 文档里写的业务快捷命令是否在 CLI 里注册
 * 5. 快捷命令绑定的 operation 是否都能解析
 *
 * 用法：node tools/validate.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SKILLS = path.join(ROOT, 'skills');

const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'catalog', 'catalog.json'), 'utf8'));
const ids = new Set(catalog.operations.map((o) => o.id));
const { SHORTCUTS } = require(path.join(ROOT, 'src', 'commands', 'shortcuts.js'));
const shortcutNames = new Set(SHORTCUTS.map((s) => s.name));

const errors = [];
const warnings = [];

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.name.endsWith('.md')) out.push(full);
  }
  return out;
}

const ID_PREFIX = /^(auth|org|workflow|form|crm|mainline|task|attend|doc|file|meeting|room|calendar|api\.calendar|message|mc|my|mail|placard|basicserver|odocexchange|ebuilder|sso|integration|i18n|user|department|formdatareport|report|daily)\b/;

const DOCS = path.join(ROOT, 'docs');
const mdFiles = [...walk(SKILLS), ...(fs.existsSync(DOCS) ? walk(DOCS) : []), path.join(ROOT, 'README.md')].filter((f) =>
  fs.existsSync(f),
);

for (const file of mdFiles) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const text = fs.readFileSync(file, 'utf8');

  if (file.endsWith('SKILL.md')) {
    const dir = path.basename(path.dirname(file));
    const fm = text.match(/^---\n([\s\S]*?)\n---/);
    if (!fm) errors.push(`${rel}: 缺少 frontmatter`);
    else {
      const name = fm[1].match(/^name:\s*(\S+)/m)?.[1];
      const desc = fm[1].match(/^description:\s*(.+)$/m)?.[1];
      if (!name) errors.push(`${rel}: frontmatter 缺少 name`);
      else if (name !== dir) errors.push(`${rel}: name「${name}」与目录「${dir}」不一致`);
      if (!desc || desc.length < 20) errors.push(`${rel}: description 过短，影响技能路由`);
    }
  }

  // e10 api call <id>
  for (const m of text.matchAll(/e10 api call ([A-Za-z0-9_.{}#]+)/g)) {
    const id = m[1].replace(/[.。，,]$/, '');
    if (!ids.has(id) && !id.includes('<')) errors.push(`${rel}: 引用了不存在的接口「${id}」`);
  }

  // 反引号里的 operation id
  for (const m of text.matchAll(/`([a-z][A-Za-z0-9_]*(?:\.[A-Za-z0-9_]+)+)`/g)) {
    const token = m[1];
    if (!ID_PREFIX.test(token)) continue;
    if (token.includes('e10.') || token.endsWith('.md') || token.endsWith('.json') || token.endsWith('.js')) continue;
    if (!ids.has(token)) errors.push(`${rel}: 反引号中的接口 id 不存在「${token}」`);
  }

  // 快捷命令 e10 <domain> <sub>
  for (const m of text.matchAll(/e10 (org|workflow|form|crm|project|attend|doc|message|meeting) ([a-z][a-z-]*)/g)) {
    const name = `${m[1]} ${m[2]}`;
    if (!shortcutNames.has(name)) errors.push(`${rel}: 未实现的快捷命令「${name}」`);
  }

  // 相对链接
  for (const m of text.matchAll(/\]\(([^)#]+\.md)\)/g)) {
    const target = m[1];
    if (/^https?:/.test(target)) continue;
    const resolved = path.resolve(path.dirname(file), target);
    if (!fs.existsSync(resolved)) errors.push(`${rel}: 链接指向不存在的文件「${target}」`);
  }
}

// 快捷命令绑定的 operation 必须可解析
for (const s of SHORTCUTS) {
  if (!ids.has(s.op)) errors.push(`src/commands/shortcuts.js: 「${s.name}」绑定了不存在的接口「${s.op}」`);
}

// catalog 自身健康检查
for (const op of catalog.operations) {
  if (!op.method || !op.path) errors.push(`catalog: ${op.id} 缺少方法或路径`);
  if (!op.title) warnings.push(`catalog: ${op.id} 缺少标题`);
}
const dup = catalog.operations.map((o) => o.id).filter((v, i, a) => a.indexOf(v) !== i);
if (dup.length) errors.push(`catalog: 存在重复 id ${[...new Set(dup)].join(', ')}`);

// 连接器清单（ai.workbuddy/cli.json）：必须满足宿主的授权协议
const cliJsonPath = path.join(ROOT, 'ai.workbuddy', 'cli.json');
if (!fs.existsSync(cliJsonPath)) {
  errors.push('ai.workbuddy/cli.json: 缺失');
} else {
  const cli = JSON.parse(fs.readFileSync(cliJsonPath, 'utf8'));
  const authEntries = Array.isArray(cli.auth) ? cli.auth : [{ command: cli.auth, authUrlDomain: cli.authUrlDomain }];
  for (const entry of authEntries) {
    for (const [platform, cmd] of Object.entries(entry.command || {})) {
      if (!String(cmd).includes('--is-connector')) errors.push(`cli.json: auth.${platform} 缺少 --is-connector`);
      if (!String(cmd).includes('auth login')) errors.push(`cli.json: auth.${platform} 未调用 auth login`);
    }
    const domain = entry.authUrlDomain || cli.authUrlDomain;
    if (domain !== '127.0.0.1') errors.push(`cli.json: authUrlDomain 应为 127.0.0.1（本地授权页即刻跳转 OA），当前 ${domain}`);
  }
  if (cli.authWaitForExit !== true) errors.push('cli.json: authWaitForExit 必须为 true（宿主等待 CLI 退出）');
  if (cli.authSuppressBrowser !== true) errors.push('cli.json: authSuppressBrowser 必须为 true（由宿主打开页面）');
  if (!cli.statusMatchJson || cli.statusMatchJson.loggedIn === undefined) errors.push('cli.json: statusMatchJson 缺少 loggedIn');
  for (const [platform, cmd] of Object.entries(cli.status || {})) {
    if (!String(cmd).includes('--json')) errors.push(`cli.json: status.${platform} 需要 --json`);
  }
}

const skills = fs
  .readdirSync(SKILLS, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name);

console.log(`检查 ${skills.length} 个技能、${mdFiles.length} 个 Markdown、${catalog.operations.length} 个接口`);
for (const w of [...new Set(warnings)]) console.log(`  ! ${w}`);
if (errors.length) {
  console.error(`\n发现 ${errors.length} 个问题：`);
  for (const e of [...new Set(errors)]) console.error(`  ✗ ${e}`);
  process.exit(1);
}
console.log('✓ 全部检查通过');
