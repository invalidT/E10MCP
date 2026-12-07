/**
 * 本地 Mock OA：模拟 E10 开放平台（OAuth2）与 E9 开放平台（appid + RSA）。
 * 仅用于自动化联调，不参与生产逻辑。
 */
import http from 'node:http';
import crypto from 'node:crypto';

export async function startMock({ e9PublicKey = '', e9PrivateKey = '' } = {}) {
  const codes = new Map(); // code -> {expiresAt, used}
  const tokens = new Map(); // token -> expiresAt
  const accountTokens = new Map(); // etLoginToken -> account
  let tokenSeq = 0;
  const calls = [];

  /** 人员/账号夹具：multi 账号故意映射到两个人员档案，用于验证多身份选择 */
  const users = {
    zhangsan: {
      password: 'Passw0rd!',
      employeeId: '1001',
      name: '张三',
      dept: '研发中心',
      jobNum: 'A001',
      mobile: '13800000001',
      email: 'zhangsan@example.com',
    },
    multi: {
      password: 'Passw0rd!',
      employeeId: '205',
      altUserId: '101',
      name: '李四',
      dept: '上海分部',
      jobNum: 'B002',
      mobile: '13800000002',
      email: 'lisi@example.com',
    },
    e9user: {
      password: 'Passw0rd!',
      employeeId: '9001',
      name: '王五',
      dept: '华东大区',
      jobNum: 'E9001',
      mobile: '13800000003',
      email: 'wangwu@example.com',
    },
  };

  const e10Fixtures = {
    '/api/hrm/restful/queryOrg': () => ({
      message: { errcode: '0', errmsg: 'success' },
      orgList: [{ id: '1', name: '泛微科技', type: 'subcompany' }, { id: '2', name: '研发中心', type: 'department' }],
    }),
    '/department/v2/list': () => ({
      message: { errcode: '0', errmsg: 'success' },
      department: [{ id: '2', name: '研发中心', status: true, delete: false }],
    }),
    '/user/v3/departmentUsers': () => ({
      message: { errcode: '0', errmsg: 'success' },
      users: [{ id: '1001', name: '张三', status: 'normal' }],
    }),
    '/user/v3/get': () => ({ message: { errcode: '0', errmsg: 'success' }, user: { id: '1001', name: '张三' } }),
    '/api/hrm/restful/queryEmployee': () => ({
      message: { errcode: '0', errmsg: 'success' },
      employeeList: [{ id: '1001', name: '张三', jobNum: 'A001' }],
    }),
    '/api/workflow/list/paService/v1/getToDoWorkflowRequestList': () => ({
      message: { errcode: '0', errmsg: 'success' },
      dataList: [
        { requestId: '847719101440745472', requestName: '差旅报销-张三', requestMark: 'BX20261201', creatorName: '张三' },
        { requestId: '847719101440745473', requestName: '采购申请-李四', requestMark: 'CG20261201', creatorName: '李四' },
      ],
    }),
    '/api/workflow/list/paService/v1/getToDoWorkflowRequestCount': () => ({
      message: { errcode: '0', errmsg: 'success' },
      count: 2,
    }),
    '/api/workflow/core/paService/v1/submitRequest': () => ({ message: { errcode: '0', errmsg: 'success' }, status: 'ok' }),
    '/api/workflow/core/paService/v1/rejectRequest': () => ({ message: { errcode: '0', errmsg: 'success' } }),
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://127.0.0.1`);
    const body = await readBody(req);
    calls.push({ method: req.method, path: url.pathname, query: Object.fromEntries(url.searchParams), body, headers: req.headers });

    const send = (status, payload) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(payload));
    };

    /* ------------------------- E10：OAuth2 ------------------------- */
    if (url.pathname === '/oauth2/authorize' && req.method === 'GET') {
      const corpid = url.searchParams.get('corpid');
      if (corpid !== 'corp-1') return send(200, { errcode: '100007', errmsg: 'corpId无效' });
      const code = `code-${crypto.randomBytes(6).toString('hex')}`;
      codes.set(code, { expiresAt: Date.now() + 10 * 60 * 1000, used: false });

      // 带 redirect_uri 时模拟 OA 自己的「应用授权页」：返回 HTML，页面上确认后回跳
      const redirectUri = url.searchParams.get('redirect_uri');
      if (redirectUri) {
        const state = url.searchParams.get('state') || '';
        const target = `${redirectUri}${redirectUri.includes('?') ? '&' : '?'}code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`;
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(
          `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>泛微 OA 登录</title></head>` +
            `<body><h1>泛微 OA 登录</h1><p>请使用 OA 账号登录并确认授权</p>` +
            `<a id="consent" href="${target.replace(/"/g, '&quot;')}">同意并授权</a></body></html>`,
        );
      }
      return send(200, { errcode: '0', errmsg: 'success', code });
    }

    if (url.pathname === '/oauth2/access_token' && req.method === 'POST') {
      if (body.app_key !== 'app-key-1' || body.app_secret !== 'app-secret-1') {
        return send(200, { errcode: '200005', errmsg: 'app_key或者app_secret无效' });
      }
      const rec = codes.get(body.code);
      if (!rec || rec.used || Date.now() > rec.expiresAt) {
        return send(200, { errcode: '200004', errmsg: 'code无效' });
      }
      rec.used = true;
      const token = `at-${++tokenSeq}`;
      tokens.set(token, Date.now() + 7200 * 1000);
      return send(200, {
        errcode: '0',
        errmsg: 'success',
        accessToken: token,
        acessToken: token,
        refreshToken: `rt-${tokenSeq}`,
        expires_in: 7200,
      });
    }

    if (url.pathname === '/oauth2/refresh_token' && req.method === 'POST') {
      if (!String(body.refresh_token || '').startsWith('rt-')) {
        return send(200, { errcode: '300001', errmsg: 'refresh_token无效' });
      }
      const token = `at-${++tokenSeq}`;
      tokens.set(token, Date.now() + 7200 * 1000);
      return send(200, { errcode: '0', errmsg: 'success', accessToken: token, refreshToken: body.refresh_token, expires_in: 7200 });
    }

    /* -------------- E10 集成中心原生 OAuth2（认证协议管理） -------------- */
    if (url.pathname === '/papi/sso/oauth2.0/authorize' && req.method === 'GET') {
      const clientId = url.searchParams.get('client_id');
      if (clientId !== 'native-client') return send(200, { code: '1001', msg: 'client_id 无效', status: 400 });
      const code = `nt-${crypto.randomBytes(6).toString('hex')}`;
      codes.set(code, { expiresAt: Date.now() + 10 * 60 * 1000, used: false });
      const redirectUri = url.searchParams.get('redirect_uri');
      if (redirectUri) {
        const state = url.searchParams.get('state') || '';
        const target = `${redirectUri}${redirectUri.includes('?') ? '&' : '?'}code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`;
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(`<!doctype html><html><head><meta charset="utf-8"></head><body>原生授权页<a id="consent" href="${target}">同意授权</a></body></html>`);
      }
      return send(200, { code: '0', msg: 'SUCCESS', code_value: code });
    }

    if (url.pathname === '/papi/sso/oauth2.0/accessToken' && (req.method === 'POST' || req.method === 'GET')) {
      const grant = body.grant_type || url.searchParams.get('grant_type');
      const clientId = body.client_id || url.searchParams.get('client_id');
      const clientSecret = body.client_secret || url.searchParams.get('client_secret');
      if (clientId !== 'native-client' || clientSecret !== 'native-secret') {
        return send(200, { code: '1001', msg: 'client_id/client_secret 无效', status: 400 });
      }
      if (grant === 'refresh_token') {
        const rt = body.refresh_token || url.searchParams.get('refresh_token');
        if (!String(rt || '').startsWith('nrt-')) return send(200, { code: '1012', msg: 'refresh_token 失效', status: 400 });
        const token = `ntat-${++tokenSeq}`;
        tokens.set(token, Date.now() + 7200 * 1000);
        return send(200, { code: '0', msg: 'SUCCESS', access_token: token, expire: 7200, status: 200 });
      }
      const code = body.code || url.searchParams.get('code');
      const rec = codes.get(code);
      if (!rec || rec.used || Date.now() > rec.expiresAt) {
        return send(200, { code: '1005', msg: 'code 无效或已使用', status: 400 });
      }
      rec.used = true;
      const token = `ntat-${++tokenSeq}`;
      tokens.set(token, Date.now() + 7200 * 1000);
      // 授权码模式不返回 refresh_token（与真实 E10 一致）
      return send(200, { code: '0', msg: 'SUCCESS', access_token: token, expire: 7200, status: 200 });
    }

    if (url.pathname === '/papi/sso/oauth2.0/profile') {
      const accessToken = url.searchParams.get('access_token');
      if (!accessToken || !tokens.has(accessToken)) {
        return send(200, { code: '1012', msg: '参数access_token值失效', status: 400 });
      }
      return send(200, {
        code: '0',
        msg: 'SUCCESS',
        id: '1001',
        status: 200,
        attributes: { username: '张三', job_num: 'A001', mobile: '13800000001' },
      });
    }

    if (url.pathname === '/oauth2/ip/getOpenIp') {
      return send(200, { errcode: '0', ip: '127.0.0.1' });
    }

    /* -------------------- E10：账号登录相关接口 -------------------- */
    if (url.pathname === '/api/basicserver/v1/logincheck/checkAccount' && req.method === 'POST') {
      if (!body.access_token || !tokens.has(body.access_token)) {
        return send(200, { message: { errcode: '200007', errmsg: '无效的access_token' } });
      }
      const u = users[body.param1];
      const passed = Boolean(u) && u.password === body.param2;
      return send(200, {
        code: 200,
        msg: '接口返回成功',
        status: true,
        data: {
          tenantKey: 'tt-mock',
          employeeId: passed ? Number(u.employeeId) : null,
          userId: passed ? Number(u.employeeId) + 1 : null,
          checkResult: String(passed),
          account: body.param1,
        },
      });
    }

    if (url.pathname === '/oauth2/get_logintoken' && req.method === 'POST') {
      if (body.app_key !== 'app-key-1' || body.app_security !== 'app-secret-1') {
        return send(200, { errcode: '200005', errmsg: 'app_key或者app_secret无效' });
      }
      const u = users[body.account];
      if (!u) return send(200, { errcode: '200010', errmsg: '账号不存在' });
      const lt = `et-${body.account}`;
      accountTokens.set(lt, body.account);
      return send(200, { errcode: '0', errmsg: 'success', etLoginToken: lt });
    }

    if (url.pathname === '/oauth2/getUserInfo' && req.method === 'POST') {
      const lt = body.eteams_token;
      if (lt && accountTokens.has(lt)) {
        const acc = accountTokens.get(lt);
        const u = users[acc];
        return send(200, {
          errcode: '0',
          errmsg: 'success',
          data: { userId: u.altUserId || u.employeeId, name: u.name, account: acc, deptName: u.dept },
        });
      }
      if (lt && tokens.has(lt)) {
        return send(200, {
          errcode: '0',
          errmsg: 'success',
          data: { userId: '1001', name: '张三', account: 'zhangsan', deptName: '研发中心' },
        });
      }
      return send(200, { errcode: '200004', errmsg: 'token无效' });
    }

    if (url.pathname === '/api/basicserver/v1/login/findAccount' && req.method === 'POST') {
      if (!body.access_token || !tokens.has(body.access_token)) {
        return send(200, { message: { errcode: '200007', errmsg: '无效的access_token' } });
      }
      const u = Object.values(users).find((x) => x.employeeId === String(body.userid));
      return send(200, {
        code: 200,
        status: true,
        msg: '接口返回成功',
        data: {
          loginName: u ? u.account || '' : '',
          jobNum: u?.jobNum || '',
          account: u ? Object.keys(users).find((k) => users[k] === u) : '',
          mobile: u?.mobile || '',
          email: u?.email || '',
        },
      });
    }

    /* -------------------- E9：登录校验与会话 -------------------- */
    if (url.pathname === '/api/hrm/login/checkLogin' && req.method === 'POST') {
      const u = users[body.loginid];
      if (!u || u.password !== body.password) {
        return send(200, { status: false, info: '用户名或密码错误' });
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Set-Cookie': `JSESSIONID=mock-${body.loginid}; Path=/; HttpOnly` });
      return res.end(JSON.stringify({ status: 1, info: '登录成功', userid: u.employeeId }));
    }

    if (url.pathname === '/api/hrm/user/getUserInfo') {
      const cookie = req.headers.cookie || '';
      const m = cookie.match(/JSESSIONID=mock-([^;]+)/);
      const u = m ? users[m[1]] : null;
      if (!u) return send(401, { status: false, msg: '未登录' });
      return send(200, { userid: u.employeeId, lastname: u.name, departmentname: u.dept, loginid: m[1] });
    }

    /* ------------------------- E9：applytoken ------------------------- */
    if (url.pathname === '/api/ec/dev/auth/applytoken') {
      if (req.method !== 'POST') return send(405, { status: false, msg: 'method not allowed' });
      const appid = req.headers.appid || body.appid;
      const secret = req.headers.secret || body.secret;
      if (appid !== 'e9-app-1' || !secret || !e9PrivateKey) {
        return send(401, { status: false, msg: 'appid不存在' });
      }
      try {
        const plain = crypto
          .privateDecrypt({ key: e9PrivateKey, padding: crypto.constants.RSA_PKCS1_PADDING }, Buffer.from(secret, 'base64'))
          .toString('utf8');
        const [gotAppid] = plain.split(' ');
        if (gotAppid !== appid) return send(401, { status: false, msg: 'appid与签名不匹配' });
      } catch {
        return send(401, { status: false, msg: '签名解密失败' });
      }
      const token = `e9-token-${++tokenSeq}`;
      tokens.set(token, Date.now() + 1500 * 1000);
      return send(200, { status: true, token, secrettoken: 'e9-secret' });
    }

    /* ------------------------- 业务接口鉴权 ------------------------- */
    const isE9 = Boolean(req.headers.token && req.headers.userid);
    if (!isE9) {
      const at = url.searchParams.get('access_token') || req.headers.accesstoken || req.headers.access_token;
      const exp = at ? tokens.get(at) : null;
      if (!at || !exp || Date.now() > exp) {
        return send(200, { message: { errcode: '200007', errmsg: '无效的access_token' } });
      }
    } else if (!tokens.has(req.headers.token)) {
      return send(200, { message: { errcode: '200007', errmsg: '无效的token' } });
    }

    const fixture = e10Fixtures[url.pathname];
    if (fixture) return send(200, fixture());

    return send(404, { message: { errcode: '404', errmsg: `mock 未实现：${url.pathname}` } });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;

  return {
    url: `http://127.0.0.1:${port}`,
    port,
    calls,
    /** 让所有令牌失效，用于验证 CLI 的自动重新授权 */
    invalidateTokens() {
      tokens.clear();
    },
    async close() {
      await new Promise((r) => server.close(r));
    },
  };
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      if (!text) return resolve({});
      const type = req.headers['content-type'] || '';
      if (type.includes('application/x-www-form-urlencoded')) {
        return resolve(Object.fromEntries(new URLSearchParams(text)));
      }
      try {
        resolve(JSON.parse(text));
      } catch {
        resolve({ raw: text });
      }
    });
  });
}
