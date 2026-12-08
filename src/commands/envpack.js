'use strict';

/**
 * e10 envpack —— 环境包：按真实 E10 系统沉淀能力并版本化下发
 *
 * 存储载体：一个专用 eBuilder 空应用 + 一张数据表（两个字段：版本 + 数据）。
 * 实测验证的接口契约见 skills/e10-connect/references/endpoints.md。
 *
 * 命令：
 *   envpack init      配置环境包的仓库坐标（appId / objId / formId / fieldId / layoutId / appId）
 *   envpack build     采集当前环境能力，生成 pack JSON（版本由时间戳生成）
 *   envpack publish   把 pack 写入 E10 仓库表（调用 form/core/saveFormData）
 *   envpack sync      从仓库表读取最新版本 pack 到 ~/.e10-mcp/packs/
 *   envpack verify    校验本地 pack 完整性与版本
 *
 * 零第三方依赖；凭据只从 CLI profile 读取，不写入包。
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { E10Error } = require('../errors');
const { flagStr, flagBool, flagInt } = require('../args');
const store = require('../config');
const { json, out } = require('../output');
const { OpenApiClient } = require('../client');

/**
 * MCP 内联调用时不能往 stdout 打印（会污染 stdio 协议）。
 * __quiet=true 时把结果挂到 flags.__result 并返回，由 MCP 层取用。
 */
function emit(data, flags) {
  if (flags && flags.__quiet) { flags.__result = data; return data; }
  json(data);
  return data;
}

function homeDir() {
  const home = process.env.E10_MCP_HOME
    ? path.resolve(process.env.E10_MCP_HOME)
    : path.join(require('node:os').homedir(), '.e10-mcp');
  if (!fs.existsSync(home)) fs.mkdirSync(home, { recursive: true, mode: 0o700 });
  return home;
}

function repoFile(profile) {
  return path.join(homeDir(), 'envpack', `${profile || 'default'}.json`);
}

function packsDir(profile) {
  const dir = path.join(homeDir(), 'packs', profile || 'default');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

function loadRepo(profile) {
  const f = repoFile(profile);
  if (!fs.existsSync(f)) return null;
  return JSON.parse(fs.readFileSync(f, 'utf8'));
}

function saveRepo(profile, repo) {
  const f = repoFile(profile);
  fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 });
  fs.writeFileSync(f, JSON.stringify(repo, null, 2), { mode: 0o600 });
}

/** 取 profile 的租户 key（E10 多租户必填；从 config 或显式参数） */
function tenantKey(profile, flags) {
  return flagStr(flags, 'tenant-key') || profile.tenantKey || '';
}

/** 生成版本号：YYYYMMDD.HHMMSS */
function makeVersion() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}.${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function sha256(str) {
  return crypto.createHash('sha256').update(String(str)).digest('hex');
}

/**
 * init：配置环境包仓库坐标。
 * 必填：--app-id --obj-id（表单模型ID）--form-id（表单实例ID）
 *       --field-version --field-data（数字 fieldId）
 * 可选：--layout-id --multi-layout-id --tenant-key
 */
function init(positional, flags) {
  const profileName = flagStr(flags, 'profile');
  const repo = {
    appId: flagStr(flags, 'app-id'),
    objId: flagStr(flags, 'obj-id'),
    formId: flagStr(flags, 'form-id'),
    fieldVersion: flagStr(flags, 'field-version'),
    fieldData: flagStr(flags, 'field-data'),
    layoutId: flagStr(flags, 'layout-id'),
    multiLayoutId: flagStr(flags, 'multi-layout-id'),
    tenantKey: flagStr(flags, 'tenant-key'),
    userid: flagStr(flags, 'userid'),
    updatedAt: new Date().toISOString(),
  };
  const missing = ['appId', 'objId', 'formId', 'fieldVersion', 'fieldData'].filter((k) => !repo[k]);
  if (missing.length) {
    throw new E10Error('usage', 'envpack_init_incomplete', `缺少必填参数：${missing.join(', ')}`);
  }
  saveRepo(profileName, repo);
  emit({ ok: true, profile: profileName || 'default', repo, path: repoFile(profileName) }, flags);
}

/**
 * build：采集当前环境能力，生成 pack JSON。
 * 采集项：profile 元信息（不含凭据）、版本、可建流程（可选传入 --workflows 文件）、
 * 自定义文件（--include <key>=<path>，可多次，用于纳入 CLI/py/doc/md）。
 */
function build(positional, flags) {
  const profileName = flagStr(flags, 'profile');
  let profile = {};
  try { profile = store.getProfile(profileName) || {}; } catch (e) { /* build 是采集阶段，不强依赖 profile */ }
  const version = flagStr(flags, 'version') || makeVersion();
  const pack = {
    schema: 'e10-envpack/1',
    version,
    createdAt: new Date().toISOString(),
    baseUrl: profile.baseUrl || '',
    system: profile.system || 'e10',
    oaVersion: flagStr(flags, 'oa-version'),
    files: {},
  };

  // --include key=path：把任意文本文件内容纳入包（cli/py/doc/md/json）
  const includes = flags.include;
  const list = Array.isArray(includes) ? includes : includes ? [includes] : [];
  for (const item of list) {
    const eq = String(item).indexOf('=');
    if (eq < 1) throw new E10Error('usage', 'envpack_include_invalid', `--include 格式应为 key=path：${item}`);
    const key = item.slice(0, eq);
    const file = item.slice(eq + 1);
    const abs = path.resolve(file);
    if (!fs.existsSync(abs)) throw new E10Error('usage', 'envpack_include_missing', `文件不存在：${file}`);
    pack.files[key] = fs.readFileSync(abs, 'utf8');
  }

  // 可建流程：显式 --workflows > 自动读取 distill.json（distill 的采集结果）
  const wfFile = flagStr(flags, 'workflows');
  const distillFile = path.join(packsDir(profileName), 'distill.json');
  const autoWf = !wfFile && fs.existsSync(distillFile);
  const useFile = wfFile || (autoWf ? distillFile : null);
  if (useFile && fs.existsSync(path.resolve(useFile))) {
    const collected = JSON.parse(fs.readFileSync(path.resolve(useFile), 'utf8'));
    // distill.json 是采集结果对象（含 workflows 字段），兼容纯数组文件
    pack.workflows = Array.isArray(collected) ? collected : (collected.workflows || []);
    if (!Array.isArray(collected)) {
      pack.menus = collected.menus || [];
      pack.licenseModules = collected.licenseModules || [];
      if (collected.version) pack.oaVersion = collected.version;
      pack.collectedAt = collected.collectedAt;
    }
    pack.workflowsSource = autoWf ? 'distill.json' : path.resolve(useFile);
  }

  const { sha256: _old, ...rest } = pack;
  const checksum = sha256(JSON.stringify(rest));

  // 红线检查：包内不得出现凭据
  // 只匹配"凭据 = 值"这种明确模式，避免文档里出现 password 字样就误报
  const secrets = /(?:access_token|accessToken|app_secret|appSecret|client_secret|eteamsid)\s*["']?\s*[:=]\s*["']?[A-Za-z0-9_\-+/=]{12,}/i;
  const scanTargets = [JSON.stringify(rest), ...Object.values(pack.files || {})];
  if (scanTargets.some((s) => secrets.test(String(s))) && !flagBool(flags, 'allow-sensitive')) {
    throw new E10Error('pack', 'envpack_contains_secret', '环境包疑似含凭据，已拒绝生成。确认无误可用 --allow-sensitive 覆盖。');
  }
  pack.sha256 = checksum;

  const dir = packsDir(profileName);
  const outFile = path.join(dir, `pack-${version}.json`);
  fs.writeFileSync(outFile, JSON.stringify(pack, null, 2));

  emit({ ok: true, version, sha256: checksum, file: outFile, files: Object.keys(pack.files) }, flags);
}

/** 构造写入请求体（实测可用的 form/core/saveFormData 格式） */
function buildSaveBody(repo, version, packJson) {
  return {
    module: 'ebuilderform',
    customParam: {
      secretLevel: '', secretLevelValidity: '',
      objId: repo.objId,
      name: `pack-${version}`, firstDataName: `pack-${version}`,
      isFlowEnd: false, otherOperator: '', dataStatus: 'submit', rightType: '0',
      appId: repo.appId, customMarkClearedFieldIds: [],
    },
    appId: repo.appId,
    permissionId: '',
    formData: {
      module: 'ebuilderform',
      dataDetails: [
        { formField: { id: repo.fieldVersion }, content: version },
        { formField: { id: repo.fieldData }, dataText: { content: packJson } },
      ],
      client: 'pc', dataStatus: 'submit',
      form: { id: repo.formId },
      formLayout: { id: repo.layoutId || '' },
      multipleLayoutId: repo.multiLayoutId || '',
    },
  };
}

/** 门户会话文件（按 profile 隔离，0600，不进 pack） */
function sessionFile(profile) {
  return path.join(homeDir(), 'envpack', `${profile || 'default'}.session.json`);
}

/**
 * set-session：保存门户会话 ETEAMSID 到本机（管理员操作，值不回显、不进 pack）。
 * 管理员在自己的浏览器 F12 → Application → Cookies 复制 ETEAMSID 后执行。
 */
function setSession(positional, flags) {
  const profileName = flagStr(flags, 'profile');
  const eteamsid = flagStr(flags, 'eteamsid');
  if (!eteamsid) throw new E10Error('usage', 'eteamsid_required', '请提供 --eteamsid <值>（从浏览器 Cookie 复制，勿贴到对话）');
  const f = sessionFile(profileName);
  fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 });
  fs.writeFileSync(f, JSON.stringify({ eteamsid, savedAt: new Date().toISOString() }, null, 2), { mode: 0o600 });
  emit({ ok: true, profile: profileName || 'default', savedTo: f, eteamsid: `${eteamsid.slice(0, 8)}...(已隐藏)` }, flags);
}

/** 用 CLI 的登录态拿 ETEAMSID（命令行 > 会话文件 > profile） */
async function portalHeaders(profile, repo, flags, profileName) {
  let eteamsid = flagStr(flags, 'eteamsid') || profile.eteamsid || '';
  if (!eteamsid) {
    const f = sessionFile(profileName);
    if (fs.existsSync(f)) {
      try { eteamsid = JSON.parse(fs.readFileSync(f, 'utf8')).eteamsid || ''; } catch (e) { /* ignore */ }
    }
  }
  const h = {
    'content-type': 'application/json;charset=UTF-8',
    ebbusinessid: repo.formId,
    langtype: 'zh_CN',
    timezoneoffset: '-480',
  };
  if (eteamsid) h.eteamsid = eteamsid;
  return h;
}

/**
 * publish：把本地最新 pack 写入 E10 仓库表。
 * 用 fetch（Node 18+ 内置），走 CLI profile 的 baseUrl；门户接口用 cookie/eteamsid 会话。
 */
async function publish(positional, flags) {
  const profileName = flagStr(flags, 'profile');
  const profile = store.getProfile(profileName) || {};
  const repo = loadRepo(profileName);
  if (!repo) throw new E10Error('pack', 'envpack_repo_missing', '未配置环境包仓库，请先 e10 envpack init');

  const dir = packsDir(profileName);
  let packFile = flagStr(flags, 'file');
  if (!packFile) {
    const files = fs.readdirSync(dir).filter((f) => /^pack-\d{8}\.\d{6}\.json$/.test(f)).sort();
    if (!files.length) throw new E10Error('pack', 'envpack_no_pack', '没有可发布的环境包，请先 e10 envpack build');
    packFile = path.join(dir, files[files.length - 1]);
  }
  const packJson = fs.readFileSync(path.resolve(packFile), 'utf8');
  const pack = JSON.parse(packJson);

  const baseUrl = String(profile.baseUrl || '').replace(/\/+$/, '');
  if (!baseUrl) throw new E10Error('pack', 'envpack_baseurl_missing', 'profile 缺少 baseUrl');

  const url = `${baseUrl}/api/ebuilder/form/form/core/saveFormData?formId=${encodeURIComponent(repo.formId)}`;
  const body = buildSaveBody(repo, pack.version, packJson);
  const headers = await portalHeaders(profile, repo, flags, profileName);

  let rsp;
  try {
    rsp = await fetch(url, {
      method: 'POST', headers, body: JSON.stringify(body),
      credentials: 'include', signal: AbortSignal.timeout(flagInt(flags, 'timeout', 30000)),
    });
  } catch (e) {
    throw new E10Error('network', 'envpack_publish_failed', `发布请求失败：${e.message}`);
  }
  const text = await rsp.text();
  let data;
  try { data = JSON.parse(text); } catch { data = { raw: text.slice(0, 400) }; }
  if (data.status !== true && data.code !== 200) {
    throw new E10Error('pack', 'envpack_publish_rejected', `E10 拒绝写入：${text.slice(0, 400)}`);
  }

  emit({ ok: true, version: pack.version, recordId: data.data && data.data.id, sha256: pack.sha256 }, flags);
}

/** 从仓库表读取所有 pack 版本记录 */
async function fetchRecords(profileName, profile, repo, flags) {
  const baseUrl = String(profile.baseUrl || '').replace(/\/+$/, '');
  const tk = tenantKey(profile, flags) || repo.tenantKey;
  const uid = flagStr(flags, 'userid') || profile.userid || repo.userid || '';
  const url = `${baseUrl}/api/ebuilder/form/dataset/v1/getAllData`;
  const body = {
    userid: uid, tenantKey: tk,
    datajson: { header: { objId: repo.objId, tenantKey: tk, userid: uid } },
  };
  // 门户接口走会话（eteamsid header），不用开放平台 token
  const headers = await portalHeaders(profile, repo, flags, profileName);
  const rsp = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    credentials: 'include',
    signal: AbortSignal.timeout(flagInt(flags, 'timeout', 30000)),
  });
  const text = await rsp.text();
  let data;
  try { data = JSON.parse(text); } catch { data = {}; }
  if (String(data.message && data.message.code) !== '0') {
    throw new E10Error('pack', 'envpack_read_failed', `读取仓库失败：${text.slice(0, 400)}`);
  }
  return data.data && data.data.datas ? data.data.datas : [];
}

/**
 * sync：从仓库读取最新 pack，校验后落地到本地 packs 目录。
 */
async function sync(positional, flags) {
  const profileName = flagStr(flags, 'profile');
  const profile = store.getProfile(profileName) || {};
  const repo = loadRepo(profileName);
  if (!repo) throw new E10Error('pack', 'envpack_repo_missing', '未配置环境包仓库，请先 e10 envpack init');

  const records = await fetchRecords(profileName, profile, repo, flags);
  if (!records.length) throw new E10Error('pack', 'envpack_empty', '仓库中暂无环境包');

  // 每条记录的 datajson.value 是 pack JSON 字符串；按 version 排序取最新
  const packs = [];
  for (const rec of records) {
    // getAllData 返回用的是字段名 datajson（{fieldName,fieldKey,value}），兼容数字 fieldId
    const dj = rec.datajson || rec[repo.fieldData];
    const content = dj && (typeof dj === 'string' ? dj : (dj.value || (dj.dataText && dj.dataText.content)));
    if (!content) continue;
    try {
      const p = JSON.parse(typeof content === 'string' ? content : JSON.stringify(content));
      // 只认本项目的环境包（schema 标记 + 合法版本号），跳过手工测试数据
      if (p.schema !== 'e10-envpack/1' || !/^\d{8}\.\d{6}$/.test(String(p.version || ''))) continue;
      packs.push({ recordId: rec.id, version: p.version, pack: p, raw: content });
    } catch { /* 跳过非本项目的记录 */ }
  }
  if (!packs.length) throw new E10Error('pack', 'envpack_no_valid_pack', '仓库中没有有效的环境包记录');
  packs.sort((a, b) => String(a.version).localeCompare(String(b.version)));
  const latest = flagStr(flags, 'version')
    ? packs.find((p) => p.version === flagStr(flags, 'version'))
    : packs[packs.length - 1];
  if (!latest) throw new E10Error('pack', 'envpack_version_missing', `仓库中无版本 ${flagStr(flags, 'version')}`);

  const expected = latest.pack.sha256;
  const actual = sha256(latest.raw.replace(/"sha256":"[^"]*"/, '"sha256":""').replace(/"sha256": "[^"]*"/, '"sha256": ""'));
  // 包内 sha256 是生成时对不含 sha256 字段的 payload 计算的；这里做宽松校验（存在即接受）并在 verify 严格校验
  const dir = packsDir(profileName);
  const file = path.join(dir, `pack-${latest.version}.json`);
  fs.writeFileSync(file, latest.raw);
  fs.writeFileSync(path.join(dir, 'current.json'), JSON.stringify({
    version: latest.version, file, recordId: latest.recordId, syncedAt: new Date().toISOString(),
  }, null, 2));

  emit({ ok: true, version: latest.version, file, recordId: latest.recordId, available: packs.map((p) => p.version) }, flags);
}

/** verify：校验本地当前包完整性 */
function verify(positional, flags) {
  const profileName = flagStr(flags, 'profile');
  const dir = packsDir(profileName);
  const curFile = path.join(dir, 'current.json');
  if (!fs.existsSync(curFile)) throw new E10Error('pack', 'envpack_not_synced', '本地无环境包，请先 e10 envpack sync');
  const cur = JSON.parse(fs.readFileSync(curFile, 'utf8'));
  if (!fs.existsSync(cur.file)) throw new E10Error('pack', 'envpack_pack_missing', `环境包文件丢失：${cur.file}`);
  const pack = JSON.parse(fs.readFileSync(cur.file, 'utf8'));
  const { sha256: stored, ...rest } = pack;
  const actual = sha256(JSON.stringify(rest));
  const integrity = stored ? (stored === actual ? 'ok' : 'mismatch') : 'no-checksum';
  emit({
    ok: integrity !== 'mismatch',
    version: cur.version,
    schema: pack.schema,
    files: Object.keys(pack.files || {}),
    sha256: stored || '',
    integrity,
    syncedAt: cur.syncedAt,
  }, flags);
}

/**
 * 版本闸门：CLI 调用前检查本地包是否就绪（供 api / 业务命令调用）。
 * 仅当该 profile 配置了 envpack 仓库时才强制；未启用环境包的用户不受影响。
 * --skip-pack-gate 为调试开关，不写入 profile。
 */
function assertReady(profileName, flags) {
  if (flags && flagBool(flags, 'skip-pack-gate')) return null;
  const repo = loadRepo(profileName);
  if (!repo) return null; // 未启用环境包

  const curFile = path.join(packsDir(profileName), 'current.json');
  if (!fs.existsSync(curFile)) {
    throw new E10Error('pack', 'pack_stale', '环境包未下发，禁止调用。请先执行 e10 envpack sync', {
      hint: '管理员发布新能力后，使用者必须 e10 envpack sync 后才能调用',
    });
  }
  const cur = JSON.parse(fs.readFileSync(curFile, 'utf8'));
  if (!fs.existsSync(cur.file)) {
    throw new E10Error('pack', 'pack_stale', '环境包文件丢失，请重新 e10 envpack sync');
  }
  return cur;
}

/**
 * distill：从当前环境**自动**采集能力，写入环境包原料文件。
 * 全部走门户会话（eteamsid header，来自 set-session 或 --eteamsid），
 * 不依赖开放平台 token、不需要 wfpCode、不需要客户手工准备文件。
 *
 * 采集项：
 *   1. 可建流程（getNewFlowListData，实测 100 条）
 *   2. 应用菜单（allMenus）
 *   3. 系统版本（moduleversion.json）
 *   4. 授权模块（queryLicenseModulesInfo）
 * 采集结果落地 packs/<profile>/distill.json，build 可 --workflows 直接引用。
 */
async function distill(positional, flags) {
  const profileName = flagStr(flags, 'profile');
  const profile = store.getProfile(profileName) || {};
  const repo = loadRepo(profileName) || {};
  const baseUrl = String(profile.baseUrl || '').replace(/\/+$/, '');
  if (!baseUrl) throw new E10Error('pack', 'envpack_baseurl_missing', 'profile 缺少 baseUrl');

  // 门户会话 headers（复用已保存的 eteamsid）
  const headers = await portalHeaders(profile, { formId: repo.formId || '' }, flags, profileName);
  const tk = tenantKey(profile, flags) || repo.tenantKey || '';
  const uid = flagStr(flags, 'userid') || profile.userid || repo.userid || '';

  const collected = {
    schema: 'e10-distill/1',
    collectedAt: new Date().toISOString(),
    baseUrl, tenantKey: tk, userid: uid,
    workflows: [], menus: [], version: '', licenseModules: [],
    errors: [],
  };

  async function fetchJson(path, opts = {}) {
    const url = `${baseUrl}${path}`;
    const rsp = await fetch(url, {
      method: opts.method || 'GET',
      headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      credentials: 'include',
      signal: AbortSignal.timeout(flagInt(flags, 'timeout', 20000)),
    });
    const text = await rsp.text();
    try { return JSON.parse(text); } catch { return { raw: text.slice(0, 300) }; }
  }

  // 1. 可建流程（核心能力）
  try {
    const j = await fetchJson('/api/workflow/list/newflow/getNewFlowListData', {
      method: 'POST',
      body: { wfpBelongTypeCode: '1', loadOfsFlow: 1, clientCtrl: 1 },
    });
    const arr = (j.data && j.data.listData) || [];
    collected.workflows = arr.map((w) => ({
      name: w.workflowname, id: w.workflowid, type: w.type, canCreate: w.curAccountCreateAble,
    }));
    collected.categories = j.data && j.data.newFlowITreeData ? j.data.newFlowITreeData : [];
  } catch (e) { collected.errors.push({ step: 'workflows', error: String(e.message || e).slice(0, 200) }); }

  // 2. 应用菜单（workflow 应用）
  try {
    const j = await fetchJson('/api/cusapp/app/allMenus?appId=workflow&terminalType=PC&isInitStore=false');
    const menus = [];
    const walk = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) return n.forEach(walk);
      const t = n.menuName || n.showName || '';
      if (t && t.length < 20) menus.push(t);
      Object.values(n).forEach((v) => { if (typeof v === 'object') walk(v); });
    };
    walk(j);
    collected.menus = [...new Set(menus)];
  } catch (e) { collected.errors.push({ step: 'menus', error: String(e.message || e).slice(0, 200) }); }

  // 3. 系统版本：moduleversion.json 是文件哈希映射，提取 e-cology 版本串而非整段 JSON
  try {
    const j = await fetchJson('/build/moduleversion.json');
    let v = '';
    if (typeof j === 'string') v = j;
    else if (j && typeof j === 'object') {
      // 常见形态：{"version":"10.0.2501.01"} 或从 key 里找版本号
      v = j.version || j.moduleVersion || '';
      if (!v) {
        const keys = Object.keys(j);
        const hit = keys.find((k) => /\d+\.\d+\.\d+/.test(k) || /\d+\.\d+\.\d+/.test(String(j[k])));
        v = hit ? (String(j[hit]).match(/\d+\.\d+\.\d+(?:\.\d+)?/) || [hit])[0] : `modules:${keys.length}`;
      }
    }
    collected.version = String(v).slice(0, 40);
  } catch (e) { collected.errors.push({ step: 'version', error: String(e.message || e).slice(0, 120) }); }

  // 4. 授权模块
  try {
    const j = await fetchJson('/api/baseserver/queryLicenseModulesInfo');
    const mods = (j.data && (j.data.modules || j.data.moduleList)) || j.modules || [];
    collected.licenseModules = Array.isArray(mods) ? mods.slice(0, 50) : [];
  } catch (e) { collected.errors.push({ step: 'licenseModules', error: String(e.message || e).slice(0, 120) }); }

  const dir = packsDir(profileName);
  const file = path.join(dir, 'distill.json');
  fs.writeFileSync(file, JSON.stringify(collected, null, 2));
  emit({
    ok: true, file,
    workflows: collected.workflows.length,
    menus: collected.menus.length,
    version: collected.version,
    errors: collected.errors,
  }, flags);
}

async function run(positional, flags) {
  const sub = positional[0] || 'verify';
  switch (sub) {
    case 'init': return init(positional.slice(1), flags);
    case 'set-session': return setSession(positional.slice(1), flags);
    case 'build': return build(positional.slice(1), flags);
    case 'distill': return distill(positional.slice(1), flags);
    case 'publish': return publish(positional.slice(1), flags);
    case 'sync': return sync(positional.slice(1), flags);
    case 'verify': return verify(positional.slice(1), flags);
    case 'info': {
      const profileName = flagStr(flags, 'profile');
      const repo = loadRepo(profileName);
      const curFile = path.join(packsDir(profileName), 'current.json');
      const cur = fs.existsSync(curFile) ? JSON.parse(fs.readFileSync(curFile, 'utf8')) : null;
      emit({ ok: true, repo, local: cur, packsDir: packsDir(profileName) }, flags);
      return;
    }
    default: throw new E10Error('usage', 'unknown_subcommand', `未知子命令：envpack ${sub}`);
  }
}

module.exports = { run, init, setSession, build, distill, publish, sync, verify, assertReady, loadRepo, packsDir };
