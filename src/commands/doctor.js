'use strict';

/**
 * e10 doctor —— 环境自检
 */

const fs = require('node:fs');
const path = require('node:path');
const store = require('../config');
const catalog = require('../catalog');
const { out, table } = require('../output');
const { flagBool } = require('../args');
const { OpenApiClient } = require('../client');
const { E10Auth } = require('../client/e10auth');
const { E9Auth } = require('../client/e9auth');

async function doctor(positional, flags) {
  const rows = [];
  const add = (name, ok, detail) => rows.push([ok === true ? '✓' : ok === false ? '✗' : '·', name, detail || '']);

  const major = Number(process.versions.node.split('.')[0]);
  add('Node 运行时', major >= 18, `v${process.versions.node}（要求 >= 18）`);

  let catalogOk = true;
  try {
    const meta = catalog.meta();
    add('接口目录', meta.count > 0, `v${meta.version}，${meta.count} 个接口`);
  } catch (e) {
    catalogOk = false;
    add('接口目录', false, e.message);
  }

  const cfg = store.loadConfig();
  const names = Object.keys(cfg.profiles);
  add('配置文件', true, store.configPath());
  add('Profile 数量', names.length > 0, names.length ? names.join('、') : '尚未配置');

  if (names.length) {
    const name = store.resolveProfileName(flags.profile);
    try {
      const profile = store.getProfile(name);
      const token = store.loadToken(name);
      add('当前 profile', true, `${name}（${(profile.system || 'e10').toUpperCase()} ${profile.baseUrl}）`);
      add('认证方式', true, profile.authMode || 'oauth2');
      add(
        '令牌状态',
        token && store.tokenValid(token, 0),
        token ? `到期 ${new Date(token.expiresAt || 0).toLocaleString('zh-CN')}` : '本地无令牌，首次调用会自动授权',
      );

      if (flagBool(flags, 'check')) {
        try {
          const client = new OpenApiClient(profile);
          await client.call(catalog.resolve('org.tree'), { current: 1, pageSize: 1 });
          add('连通性', true, '调用组织查询接口成功');
        } catch (e) {
          add('连通性', false, `${e.type}/${e.subtype}：${e.message}`);
        }
      } else {
        const auth = (profile.system || 'e10') === 'e9' ? new E9Auth(profile) : new E10Auth(profile);
        const ready =
          (profile.system || 'e10') === 'e9'
            ? Boolean(profile.e9?.appid && profile.e9?.spk && profile.userId)
            : profile.authMode === 'noauth'
              ? Boolean(profile.accessToken)
              : profile.authMode === 'basic' || profile.authMode === 'normal'
                ? Boolean(profile.accessName && profile.accessPwd && profile.corpid)
                : Boolean(profile.corpid && profile.appKey && profile.appSecret);
        add('凭据完整性', ready, ready ? '可以发起调用' : '凭据不完整，执行 e10 config show 检查');
        void auth;
      }
    } catch (e) {
      add('当前 profile', false, e.message);
    }
  }

  const authServerFile = path.join(__dirname, '..', 'authserver', 'server.js');
  add('授权网关', fs.existsSync(authServerFile), '可通过 e10 auth serve 启动');

  out(table(rows, ['', '检查项', '结果']));
  if (!catalogOk) out('\n接口目录缺失：执行 npm run catalog 重新生成。');
  if (!flagBool(flags, 'check')) out('\n提示：加 --check 会实际调用一次 OA 接口验证连通性。');
}

module.exports = { doctor };
