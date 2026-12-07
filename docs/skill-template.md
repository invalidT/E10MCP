# 业务 skill 编写模板

> 对标官方 `weaver-e10-*` skill 的结构。所有 `e10-*` 业务技能按本模板编写，
> 保证智能体收到自然语言后能"固定动作"而非每次重新推理接口。

## 一、frontmatter 必填项

```yaml
---
name: e10-<域>
description: <触发词列表>，用户提到<场景>时使用。
metadata:
  ai.workbuddy.display_name: 泛微<域>助手
  ai.workbuddy.display_name_en: Weaver <Domain> Assistant
  ai.workbuddy.description_zh: <一句话能力>
  ai.workbuddy.description_en: <one-line capability>
  ai.workbuddy.version: 1.0.0
  ai.workbuddy.author: 泛微网络科技股份有限公司
  ai.workbuddy.requires: '{"bins": ["e10"]}'
  ai.workbuddy.dependencies: '["e10-shared"]'
  ai.workbuddy.cliHelp: e10 <域> --help
---
```

## 二、正文固定六段

### 开头强约束（照抄，替换技能名）

```
**开始前必须先读 `../e10-shared/SKILL.md`**（写成相对链接）。
认证、连接器判据、CLI 独占凭证、输出契约、高风险写确认、安全红线以该文件为准。
未登录时走 `e10-connect` 默认授权入口。
```

### 1. 适用场景
列出口语化触发词，不写接口 id。例如「我有哪些待办」「查一下研发部有哪些人」。

### 2. 任务入口（每收到用户任务，先按固定步骤执行）
明确**第一轮就并行发起**的动作，例如：
- Read `e10-shared`（若未读）
- 读本域的 `references/<domain>-entry.md`（能力探测 / 版本信息）
- 其余无依赖动作

强调「不要先推理规划、不要通读所有 references」。

### 3. 选哪个命令（意图 → 命令路由表）

| 想做什么 | 命令 | 按需读 reference |
| --- | --- | --- |

- 用自然语言描述意图，命令写完整形态（省略 `--is-connector`，按 shared 判据补）。
- 写操作统一写 `e10 api prepare ... → e10 api apply ...`，不写直接调用。

### 4. 标准处理链
对每类意图给出固定动作序列：查询类 / 查看类 / 单条写 / 批量写 / 创建类。
写操作必须体现 prepare → 用户确认 → apply → 一次只读回查。

### 5. 渲染规则
明确回复用户时保留哪些字段、如何组织、什么不输出（不贴原始 JSON、不输出凭据）。
若 CLI 返回 `renderMarkdown`（后续版本），必须原样输出。

### 6. 错误处置
失败 / 超时 / 登录失效 / 接口报错的分支，一律"原样转述 + 说明未完成 + 不绕过"。

## 三、references 组织

每个域在 `references/` 下放：
- `<domain>-entry.md`：operation 清单、参数要点、版本能力探测
- 按意图拆分的细文档（query / operate / create 等），大文件要给出分段索引

## 四、验收清单

- [ ] frontmatter 完整，`name` 与目录同名
- [ ] 开头强约束指向 `e10-shared`
- [ ] 有任务入口、路由表、处理链、渲染规则、错误处置六段
- [ ] 写操作全部走 prepare → apply
- [ ] 触发词是口语，不是接口 id
- [ ] `node tools/validate.mjs` 通过
