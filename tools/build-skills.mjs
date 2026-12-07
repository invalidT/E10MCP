#!/usr/bin/env node
/**
 * build-skills.mjs
 * 从 catalog.json 生成每个技能目录下的 API 速查表（references/api-*.md），
 * 保证技能里列出的接口与官方文档、CLI 目录三者一致。
 *
 * 手写文件（SKILL.md、usage/query/operate 等）不会被覆盖。
 *
 * 用法：node tools/build-skills.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CATALOG = path.join(ROOT, 'catalog', 'catalog.json');
const SKILLS = path.join(ROOT, 'skills');

const GROUP_TO_SKILL = {
  auth: 'e10-auth',
  org: 'e10-org',
  workflow: 'e10-workflow',
  form: 'e10-form',
  crm: 'e10-crm',
  project: 'e10-project',
  attend: 'e10-attend',
  doc: 'e10-doc',
  message: 'e10-message',
  meeting: 'e10-meeting',
};

/** 没有独立技能的分组统一进共享技能 */
const EXTRA_GROUPS = ['report', 'ebuilder', 'sso', 'base', 'bridge', 'i18n', 'integration', 'expense', 'misc'];

const AUTH_PARAMS = new Set(['access_token', 'access_name', 'access_pwd', 'secret_key', 'corpid']);

const catalog = JSON.parse(fs.readFileSync(CATALOG, 'utf8'));
const ops = catalog.operations;

function requiredParams(op) {
  return op.params
    .filter((p) => p.required && !AUTH_PARAMS.has(p.name))
    .map((p) => (p.name === 'userid' ? 'userid（可自动注入）' : p.name));
}

function table(list) {
  const lines = [];
  lines.push('| 接口 id | 方法 | 路径 | 说明 | 主要必填参数 |');
  lines.push('| --- | --- | --- | --- | --- |');
  for (const op of list) {
    const title = (op.title || '').replace(/\|/g, '\\|');
    const req = requiredParams(op).join('、').replace(/\|/g, '\\|') || '—';
    lines.push(`| \`${op.id}\` | ${op.method} | \`${op.path}\` | ${title} | ${req} |`);
  }
  return lines.join('\n');
}

function header({ group, count }) {
  return [
    `# 接口速查：${group}（${count} 个）`,
    '',
    `> 由 \`tools/build-skills.mjs\` 从 \`catalog/catalog.json\`（官方文档 v${catalog.meta.version}）自动生成，请勿手工修改。`,
    '> 调用方式：`e10 api call <接口 id> --input-json \'{"参数":"值"}\'`；参数细节用 `e10 api schema <接口 id>` 查看。',
    '> 认证参数（access_token / access_name / access_pwd / corpid / secret_key）由 CLI 自动注入，不要传入。',
    '',
  ].join('\n');
}

function writeIfChanged(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === content) return false;
  fs.writeFileSync(file, content, 'utf8');
  return true;
}

let written = 0;

// 1. 每个分组 -> 对应技能
for (const [group, skill] of Object.entries(GROUP_TO_SKILL)) {
  const list = ops.filter((op) => op.group === group).sort((a, b) => a.id.localeCompare(b.id));
  if (!list.length) continue;
  const content = `${header({ group, count: list.length })}\n${table(list)}\n`;
  if (writeIfChanged(path.join(SKILLS, skill, 'references', `api-${group}.md`), content)) written += 1;
}

// 2. 其余分组 -> 共享技能的扩展接口表
for (const group of EXTRA_GROUPS) {
  const list = ops.filter((op) => op.group === group).sort((a, b) => a.id.localeCompare(b.id));
  if (!list.length) continue;
  const content = `${header({ group, count: list.length })}\n${table(list)}\n`;
  if (writeIfChanged(path.join(SKILLS, 'e10-shared', 'references', `api-${group}.md`), content)) written += 1;
}

// 3. 生成总清单，便于安装脚本与人工核对
const manifest = {
  generatedAt: new Date().toISOString(),
  catalogVersion: catalog.meta.version,
  totalOperations: ops.length,
  skills: [...new Set([...Object.values(GROUP_TO_SKILL), 'e10-shared'])].sort().map((skill) => {
    const dir = path.join(SKILLS, skill);
    const refs = fs.existsSync(path.join(dir, 'references'))
      ? fs.readdirSync(path.join(dir, 'references')).filter((f) => f.endsWith('.md')).sort()
      : [];
    const groups = Object.entries(GROUP_TO_SKILL)
      .filter(([, s]) => s === skill)
      .map(([g]) => g)
      .concat(skill === 'e10-shared' ? EXTRA_GROUPS : []);
    return {
      name: skill,
      operations: ops.filter((op) => groups.includes(op.group)).length,
      references: refs,
    };
  }),
};
writeIfChanged(path.join(SKILLS, 'manifest.json'), JSON.stringify(manifest, null, 2));

console.log(`[build-skills] 技能目录：${manifest.skills.map((s) => `${s.name}(${s.operations})`).join('、')}`);
console.log(`[build-skills] 更新文件 ${written} 个，总计覆盖 ${ops.length} 个接口`);
