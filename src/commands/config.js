'use strict';

/**
 * e10 config —— profile 配置管理
 */

const fs = require('node:fs');
const { E10Error } = require('../errors');
const store = require('../config');
const { out, json, table, maskedProfile } = require('../output');
const { flagStr, flagBool } = require('../args');

const FIELD_ALIASES = {
  'base-url': 'baseUrl',
  baseurl: 'baseUrl',
  system: 'system',
  'app-key': 'appKey',
  appkey: 'appKey',
  'app-secret': 'appSecret',
  appsecret: 'appSecret',
  corpid: 'corpid',
  userid: 'userId',
  'user-id': 'userId',
  'auth-mode': 'authMode',
  authmode: 'authMode',
  'oauth-protocol': 'oauthProtocol',
  oauthprotocol: 'oauthProtocol',
  username: 'username',
  password: 'password',
  'redirect-uri': 'redirectUri',
  redirecturi: 'redirectUri',
  'access-token': 'accessToken',
  'access-name': 'accessName',
  'access-pwd': 'accessPwd',
  'secret-key': 'secretKey',
  'pwd-hash': 'pwdHash',
  appid: 'e9.appid',
  spk: 'e9.spk',
  'e9-userid': 'e9.userId',
};

const SECRET_KEYS = new Set(['appSecret', 'accessPwd', 'accessToken', 'password', 'secretKey', 'e9.spk', 'encrypt.key', 'encrypt.privateKey']);

function setDeep(target, dottedKey, value) {
  const parts = dottedKey.split('.');
  let node = target;
  for (let i = 0; i < parts.length - 1; i += 1) {
    node[parts[i]] = node[parts[i]] || {};
    node = node[parts[i]];
  }
  node[parts[parts.length - 1]] = value;
}

function collectFields(flags) {
  const patch = {};
  for (const [flag, value] of Object.entries(flags)) {
    const key = FIELD_ALIASES[flag];
    if (!key || value === true || value === false) continue;
    setDeep(patch, key, String(value));
  }
  return patch;
}

function init(positional, flags) {
  const name = flagStr(flags, 'profile', 'default');
  const patch = collectFields(flags);
  const system = (patch.system || flagStr(flags, 'system', 'e10')).toLowerCase();

  if (!patch.baseUrl) {
    throw new E10Error('usage', 'base_url_required', '缺少 --base-url（OA 访问地址，如 https://oa.example.com）');
  }
  patch.baseUrl = patch.baseUrl.replace(/\/+$/, '');
  patch.system = system;

  if (system === 'e9') {
    patch.authMode = patch.authMode || 'appid';
    if (!patch.e9?.appid && !patch.appKey) {
      throw new E10Error('usage', 'e9_appid_required', 'E9 环境需要 --appid（E9 后台注册应用获得）');
    }
    if (!patch.e9?.spk && !patch.spk) {
      throw new E10Error('usage', 'e9_spk_required', 'E9 环境需要 --spk（应用公钥，用于 RSA 签名）');
    }
    if (!patch.userId) {
      throw new E10Error('usage', 'e9_userid_required', 'E9 环境需要 --userid（默认操作人的人员 ID）');
    }
  } else {
    patch.authMode = patch.authMode || (patch.accessToken ? 'noauth' : 'oauth2');
    patch.oauthProtocol = String(patch.oauthProtocol || 'open').toLowerCase() === 'native' ? 'native' : 'open';
    if (patch.authMode === 'oauth2') {
      if (patch.oauthProtocol === 'open' && !patch.corpid) {
        throw new E10Error('usage', 'corpid_required', '开放平台 OAuth2 缺少 --corpid（原生 OAuth2 用 --oauth-protocol native，不需要 corpid）');
      }
      if (!patch.appKey) throw new E10Error('usage', 'app_key_required', '缺少 --app-key（client_id / 应用标识）');
      if (!patch.appSecret) throw new E10Error('usage', 'app_secret_required', '缺少 --app-secret（client_secret / 应用密钥）');
    }
    if (patch.authMode === 'noauth' && !patch.accessToken) {
      throw new E10Error('usage', 'token_required', '无认证方式需要 --access-token（开放平台生成的永久令牌）');
    }
    if ((patch.authMode === 'basic' || patch.authMode === 'normal') && !patch.accessName) {
      throw new E10Error('usage', 'access_name_required', 'Basic / 普通认证需要 --access-name');
    }
  }

  const profile = store.upsertProfile(name, patch, { makeCurrent: true });
  out(`✓ 已保存 profile「${name}」→ ${store.configPath()}`);
  json(maskedProfile(profile));
}

function set(positional, flags) {
  const name = store.resolveProfileName(flagStr(flags, 'profile'));
  if (!store.hasProfile(name)) {
    throw new E10Error('config', 'profile_missing', `profile「${name}」不存在，先执行 e10 config init`);
  }
  const patch = collectFields(flags);
  // 支持 key=value 形式：e10 config set corpid=xxx
  for (const item of positional) {
    const idx = item.indexOf('=');
    if (idx < 0) continue;
    const k = item.slice(0, idx);
    const v = item.slice(idx + 1);
    const mapped = FIELD_ALIASES[k] || k;
    setDeep(patch, mapped, v);
  }
  if (Object.keys(patch).length === 0) {
    throw new E10Error('usage', 'nothing_to_set', '没有需要修改的配置项。例：e10 config set --userid 123456');
  }
  const profile = store.upsertProfile(name, patch);
  out(`✓ profile「${name}」已更新`);
  json(maskedProfile(profile));
}

function show(positional, flags) {
  const name = store.resolveProfileName(flags.profile || positional[0]);
  const profile = store.getProfile(name);
  const token = store.loadToken(name);
  const payload = {
    profile: maskedProfile(profile, { reveal: flagBool(flags, 'reveal') }),
    token: token
      ? {
          accessToken: flagBool(flags, 'reveal') ? token.accessToken : store.mask(token.accessToken),
          refreshToken: token.refreshToken ? store.mask(token.refreshToken) : undefined,
          expiresAt: token.expiresAt ? new Date(token.expiresAt).toISOString() : undefined,
          expired: !store.tokenValid(token),
          type: token.tokenType,
        }
      : null,
    files: { config: store.configPath(), token: store.tokenPath(name) },
  };
  if (flagBool(flags, 'json')) return json(payload);
  out(`profile：${name}${name === store.resolveProfileName() ? '（当前）' : ''}`);
  out(`配置文件：${payload.files.config}`);
  out('');
  json(payload.profile);
  if (payload.token) {
    out('');
    out(`令牌：${payload.token.expired ? '已过期（下次调用自动刷新）' : '有效'}`);
    out(`  到期时间：${payload.token.expiresAt || '未知'}`);
  }
}

function list() {
  const cfg = store.loadConfig();
  const names = Object.keys(cfg.profiles);
  if (!names.length) {
    out('尚未配置任何 profile。执行：e10 config init --base-url <OA地址> --app-key <key> --app-secret <secret> --corpid <corpid>');
    return;
  }
  const rows = names.map((n) => {
    const p = cfg.profiles[n];
    return [
      n === cfg.current ? `* ${n}` : `  ${n}`,
      p.system || 'e10',
      p.baseUrl || '-',
      p.authMode || 'oauth2',
      p.userId || '-',
    ];
  });
  out(table(rows, ['名称', '系统', '地址', '认证方式', '默认 userid']));
}

function use(positional) {
  const name = positional[0];
  if (!name) throw new E10Error('usage', 'profile_required', '用法：e10 config use <profile>');
  store.setCurrent(name);
  out(`✓ 当前 profile 已切换为「${name}」`);
}

function remove(positional, flags) {
  const name = positional[0] || flagStr(flags, 'profile');
  if (!name) throw new E10Error('usage', 'profile_required', '用法：e10 config remove <profile>');
  if (!flagBool(flags, 'yes') && !flagBool(flags, 'y')) {
    throw new E10Error('usage', 'confirm_required', `删除 profile「${name}」会同时删除本地令牌，请追加 --yes 确认`);
  }
  const removed = store.removeProfile(name);
  out(removed ? `✓ 已删除 profile「${name}」` : `profile「${name}」不存在`);
}

function encrypt(positional, flags) {
  const name = store.resolveProfileName(flagStr(flags, 'profile'));
  const type = (flagStr(flags, 'type', 'aes') || 'aes').toLowerCase();
  if (!['aes', 'rsa', 'none'].includes(type)) {
    throw new E10Error('usage', 'bad_encrypt_type', '加密方式仅支持 aes / rsa / none');
  }
  let cfg = { type };
  if (type === 'aes') {
    const key = flagStr(flags, 'key');
    if (!key) throw new E10Error('usage', 'key_required', 'AES 加密需要 --key（16 位字符，与开放平台应用配置一致）');
    cfg = { type, mode: (flagStr(flags, 'mode', 'ecb') || 'ecb').toLowerCase(), key, iv: flagStr(flags, 'iv', '') };
  } else if (type === 'rsa') {
    const publicKey = flagStr(flags, 'public-key');
    const privateKey = flagStr(flags, 'private-key');
    if (!publicKey || !privateKey) {
      throw new E10Error('usage', 'rsa_keys_required', 'RSA 加密需要 --public-key 与 --private-key（可用 @文件路径 读取）');
    }
    cfg = { type, publicKey: readMaybeFile(publicKey), privateKey: readMaybeFile(privateKey) };
  }
  store.upsertProfile(name, { encrypt: cfg });
  out(`✓ profile「${name}」数据加密配置已更新为 ${type}`);
}

function readMaybeFile(value) {
  if (typeof value === 'string' && value.startsWith('@')) {
    const file = value.slice(1);
    if (!fs.existsSync(file)) throw new E10Error('usage', 'file_not_found', `密钥文件不存在：${file}`);
    return fs.readFileSync(file, 'utf8').trim();
  }
  return value;
}

function pathCmd() {
  out(`配置目录：${store.homeDir()}`);
  out(`配置文件：${store.configPath()}`);
  out(`令牌目录：${require('node:path').join(store.homeDir(), 'tokens')}`);
}

module.exports = { init, set, show, list, use, remove, encrypt, path: pathCmd, SECRET_KEYS };
