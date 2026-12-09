'use strict';

/**
 * e10 CLI 入口：命令分发与帮助。
 */

const { parseArgs, flagBool } = require('./args');
const { E10Error } = require('./errors');
const { out, table, printError } = require('./output');
const { applyGlobalFlags } = require('./globalflags');
const pkg = require('../package.json');

const HELP = `
泛微 E9 / E10 开放平台智能体 CLI

用法：e10 <命令> [子命令] [选项]

全局参数（写在命令前后都生效）
  --base-url <域名>      只需域名即可登录：e10 --base-url oa.example.com auth login
                         缺省补 https://；环境名按域名自动生成，多套 OA 自动并存
  --profile <名称>       显式指定环境（可选）
  --is-connector true    连接器模式：只输出授权地址并阻塞等待，由调用方打开页面
  --skip-pack-gate       跳过环境包版本闸门（仅调试用；生产勿用）

配置
  config init            创建/覆盖 profile（--base-url --app-key --app-secret --corpid）
  config set             修改配置项（--userid / key=value）
  config show            查看当前 profile（--reveal 显示密钥明文）
  config list            列出所有 profile
  config use <name>      切换当前 profile
  config remove <name>   删除 profile（需 --yes）
  config encrypt         配置请求/响应数据加密（--type aes|rsa|none）
  config path            显示配置与令牌存放位置

授权
  auth login             打开应用授权页登录（自动识别 E9/E10，直达 OA 授权页，成功后自动保存会话）
  auth login --base-url <域名>
                         只给域名：自动识别系统并打开对应系统的授权/登录页面
  auth login --account <账号> --password <密码>
                         不开浏览器的账号登录（E10 / E9 均可）
  auth login --direct --base-url ... --app-key ... --app-secret ... --corpid ...
                         直接换取应用令牌（CI / 服务端场景）
  auth status            查看登录状态、登录方式与身份
  auth identity          查看该会话下的全部身份（* 为当前身份）
  auth identity use <序号|账号|userid>   切换当前操作身份
  auth identity remove <序号|账号|userid> 移除某个身份
  auth serve             启动授权认证网关（默认 127.0.0.1:17680）
  auth token             获取/刷新访问令牌
  auth refresh           强制刷新令牌
  auth set-token         手工写入令牌（--token --expires-in）
  auth logout [--all]    清除会话
  auth code              获取 OAuth2 code（E10 调试用）

接口
  api list [--group g] [--search 关键词] [--limit n]
  api groups             查看接口分组统计
  api schema <id>        查看接口参数
  api call <id>          调用接口（--input-json / --input 文件 / --param k=v / --as 身份）
  api prepare <id>       写操作预览：生成 preview 与 continuation，不发送请求
  api apply <id>         写操作确认执行：--continuation <token> --yes

身份提示
  需要操作人的接口会使用会话里的当前身份；一个账号关联多个身份时，
  首次调用会提示选择：e10 auth identity use <序号|账号|userid>，或用 --as 单次指定。

业务快捷命令
  org depts | users | search-user | user | tree
  workflow todo | done | mine | detail | log | approve | reject | withdraw | defs
  form categories | fields | data
  crm customers | contacts | opportunity
  project mine
  attend balance
  doc list | download | upload

其它
  memory get|set|extract 业务语义记忆（按 profile 隔离）
  envpack init|set-session|distill|build|publish|sync|verify|info
                         环境包：按真实 E10 沉淀能力、版本化下发（未 sync 禁止调用）
  portal call <path> [--method POST] [--body '<json>'] [--ebbusinessid id]
                         门户会话通道：普通用户登录即可调用内部接口，无需 app 凭据
  portal create-workflow --workflow-id <id> --userid <id> [--request-name 标题] [--form-data '<json>'] [--yes]
                         用门户会话创建流程（默认预览；--yes 后 draft=草稿 / submit=提交）
  portal submit-workflow --request-id <id> --userid <id> [--form-data '<json>'] [--yes]
                         补表单内容并提交流转（默认预览，--yes 才真实提交）
  portal apply-workflow --workflow-id <id> --userid <id> --form-data '<json>' [--request-name 标题] [--yes]
                         一步到位发起并提交（预建→存字段→flow/create，真机验证通过）
  doctor                 环境与连通性自检
  mcp                    以 MCP Server 方式运行（stdio）
  help                   显示帮助
  --version              显示版本

常见示例
  e10 auth login
  e10 auth login --base-url https://oa.example.com
  e10 auth login --account zhangsan --password ***
  e10 auth identity use 2
  e10 workflow todo --size 10
  e10 api call workflow.todo --input-json '{"pageNo":1,"pageSize":10,"mergeShow":true}'
  e10 api call workflow.approve --param requestId=847719101440745472 --param remark=同意 --as zhangsan
`;

function requireArg(positional, index, message) {
  const v = positional[index];
  if (!v) throw new E10Error('usage', 'missing_argument', message);
  return v;
}

async function dispatch(argv) {
  const { positional, flags } = parseArgs(argv);
  const cmd = positional[0];

  if (cmd === '--version' || cmd === '-v' || cmd === 'version' || flagBool(flags, 'version')) {
    out(`${pkg.name} ${pkg.version}（接口目录 ${require('./catalog').meta().version}，${require('./catalog').meta().count} 个接口）`);
    return;
  }
  if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h' || flagBool(flags, 'help')) {
    out(HELP.trim());
    return;
  }

  // 全局参数（可写在命令前后）：--base-url / --profile / --is-connector / --agent_type
  const globalInfo = applyGlobalFlags(flags);

  const configCmd = require('./commands/config');
  const authCmd = require('./commands/auth');
  const apiCmd = require('./commands/api');

  switch (cmd) {
    case 'config': {
      const sub = requireArg(positional, 1, '用法：e10 config <init|set|show|list|use|remove|encrypt|path>');
      const fn = {
        init: () => configCmd.init(positional.slice(2), flags),
        set: () => configCmd.set(positional.slice(2), flags),
        show: () => configCmd.show(positional.slice(2), flags),
        get: () => configCmd.show(positional.slice(2), flags),
        list: () => configCmd.list(),
        use: () => configCmd.use(positional.slice(2)),
        remove: () => configCmd.remove(positional.slice(2), flags),
        encrypt: () => configCmd.encrypt(positional.slice(2), flags),
        path: () => configCmd.path(),
      }[sub];
      if (!fn) throw new E10Error('usage', 'unknown_subcommand', `未知子命令：config ${sub}`);
      return fn();
    }
    case 'auth': {
      const sub = requireArg(
        positional,
        1,
        '用法：e10 auth <login|serve|status|identity|token|refresh|set-token|logout|code>',
      );
      const fn = {
        login: () => authCmd.login(positional.slice(2), flags),
        serve: () => authCmd.serve(positional.slice(2), flags),
        gateway: () => authCmd.serve(positional.slice(2), flags),
        status: () => authCmd.status(positional.slice(2), flags),
        identity: () => authCmd.identity(positional.slice(2), flags),
        whoami: () => authCmd.identity(['list'], flags),
        token: () => authCmd.token(positional.slice(2), flags),
        refresh: () => authCmd.refresh(positional.slice(2), flags),
        'set-token': () => authCmd.setToken(positional.slice(2), flags),
        logout: () => authCmd.logout(positional.slice(2), flags),
        code: () => authCmd.code(positional.slice(2), flags),
      }[sub];
      if (!fn) throw new E10Error('usage', 'unknown_subcommand', `未知子命令：auth ${sub}`);
      return fn();
    }
    case 'api': {
      const sub = positional[1] || 'list';
      const fn = {
        list: () => apiCmd.list(positional.slice(2), flags),
        groups: () => apiCmd.groups(),
        schema: () => apiCmd.schema(positional.slice(2), flags),
        describe: () => apiCmd.schema(positional.slice(2), flags),
        call: () => apiCmd.call(positional.slice(2), flags),
        run: () => apiCmd.call(positional.slice(2), flags),
        prepare: () => apiCmd.prepare(positional.slice(2), flags),
        apply: () => apiCmd.apply(positional.slice(2), flags),
      }[sub];
      if (!fn) throw new E10Error('usage', 'unknown_subcommand', `未知子命令：api ${sub}`);
      return fn();
    }
    case 'memory': {
      const memoryCmd = require('./commands/memory');
      const sub = positional[1] || 'get';
      const fn = {
        get: () => memoryCmd.get(positional.slice(2), flags),
        set: () => memoryCmd.set(positional.slice(2), flags),
        extract: () => memoryCmd.extract(positional.slice(2), flags),
      }[sub];
      if (!fn) throw new E10Error('usage', 'unknown_subcommand', `未知子命令：memory ${sub}`);
      return fn();
    }
    case 'envpack': {
      const envpackCmd = require('./commands/envpack');
      return envpackCmd.run(positional.slice(1), flags);
    }
    case 'portal': {
      const portalCmd = require('./commands/portal');
      return portalCmd.run(positional.slice(1), flags);
    }
    case 'doctor': {
      const { doctor } = require('./commands/doctor');
      return doctor(positional.slice(1), flags);
    }
    case 'mcp': {
      const { startMcp } = require('./mcp/server');
      return startMcp();
    }
    case 'commands': {
      const shortcuts = require('./commands/shortcuts');
      out(table(shortcuts.helpRows(), ['命令', '说明', '用法']));
      return;
    }
    default: {
      // 业务快捷命令：e10 org depts ...
      const shortcuts = require('./commands/shortcuts');
      const name = positional[1] ? `${cmd} ${positional[1]}` : cmd;
      if (shortcuts.SHORTCUTS.some((s) => s.name === name)) {
        return shortcuts.run(name, positional.slice(2), flags);
      }
      throw new E10Error('usage', 'unknown_command', `未知命令：${[cmd, positional[1]].filter(Boolean).join(' ')}。执行 e10 help 查看全部命令。`);
    }
  }
}

async function main(argv = process.argv.slice(2)) {
  try {
    await dispatch(argv);
  } catch (e) {
    if (e instanceof E10Error) {
      printError(e);
      process.exitCode = e.exitCode;
      return;
    }
    if (process.env.E10_DEBUG) {
      console.error(e);
    } else {
      console.error(`✗ 未预期的错误：${e.message}`);
      console.error('  设置 E10_DEBUG=1 可查看完整堆栈');
    }
    process.exitCode = 1;
  }
}

module.exports = { main, dispatch, HELP };
