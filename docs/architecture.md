# 圆桌架构总览

> 当前主路径是「服务端确定下一步 → 单步 SSE → 版本化提交 → 客户端接收已提交状态」。重编排与流式执行统一运行在 Node.js。

## 总体结构

- 前端负责呈现状态、收集席间插话和连续请求下一步；不再自行拼装已完成的 transcript。
- 服务端依据 `runCheckpoint` 确定本次唯一步骤，运行模型，并在持久化成功后返回 `state_complete`。
- 模型层统一使用 Vercel AI SDK：文本流走 `streamText`，结构化输出走 `Output.object`，列席代理走 `ToolLoopAgent`。
- UI 基础交互来自 shadcn/ui；会谈时间线、输入、计划、队列、检查点、成果与席势图来自 AI Elements。
- Skill 只从 `skills-superman/skills/` 与 `skills/` 读取，构建后汇总到 `.generated/skills-manifest.json`。

## 单步执行路径

主入口是 `POST /api/roundtable/turn`：

1. 用 `advanceTurnRequestSchema` 校验状态和 `continue | seal` 命令。
2. 验证登录、并发槽与速率限制。
3. 若幂等键已提交，直接返回数据库中的已提交状态，不重复调用模型。
4. `prepareStateForAdvance()` 补齐检查点和幂等键。
5. `requestForPreparedState()` 从检查点确定唯一的 `TurnRequest`。
6. `runSingleTurn()` 流式执行主持开场、列席发言、主持评议、轮末收束或结案。
7. `applyTurnOutcome()` 在服务端生成下一状态。
8. `persist_roundtable_step` 以 `expected_version + idempotency_key` 原子提交会话和新增消息。
9. SSE 最后发送 `state_complete`；客户端只有收到该事件才采用新状态。

对应文件：

- `app/api/roundtable/turn/route.ts`
- `lib/orchestrator/advance-roundtable-turn.ts`
- `lib/orchestrator/advance-roundtable-state.ts`
- `lib/orchestrator/run-single-turn.ts`
- `components/roundtable/use-roundtable-orchestrator.ts`

## Agent 与模型

### 主持人

- `lib/orchestrator/agents/moderator-agent.ts`
- prompt 从 `content/moderator.md` / `content/moderator-debate.md` 读取
- 负责开场、辩论评议、轮末收束、主持记忆和结构化结案

### 列席

- `lib/orchestrator/agents/participant-agent.ts`
- 每席创建独立的 AI SDK `ToolLoopAgent`
- 只提供沙箱内的 `file_read` / `list_files`，并限定在本席 skill 目录
- 席位越界输出会进入一次修复流程；工具过程不写入会谈正文

### BYOK 模型适配

- `lib/server/resolve-llm.ts` 只在服务端解密凭据
- `lib/llm/create-language-model.ts` 映射 OpenAI、Anthropic 与 OpenAI-compatible 后端
- 明文 API Key 不进入客户端状态、SSE、日志或分享快照

## 状态与持久化

核心 schema 在 `lib/spec/schema.ts`。关键字段：

- `version`：会话乐观并发版本
- `runCheckpoint.idempotencyKey`：当前步骤的稳定幂等键
- `transcript[].id / round / step`：消息身份、轮次和来源步骤
- `phase: await_user`：允许席间插话
- `mode: discussion | debate`：决定主持 prompt 和调度方式

迁移 `007_durable_turns_and_append_only_messages.sql`：

- 给会话加入 `version` 与 `last_idempotency_key`
- 给消息加入稳定 `message_id`、`round_no`、`turn_step`
- 按 `(session_id, message_id)` 幂等追加消息
- 用会话版本阻止两个页面同时覆盖同一席
- RLS 始终限定为 `auth.uid() = user_id`

旧的 `persist_roundtable_state` 仅保留给首次检查点、错误状态和旧客户端兼容；完整步骤以 `persist_roundtable_step` 为准。

## 界面结构

- 左栏：议题、模式、轮次、席位与开席操作
- 中栏：AI Elements `Conversation` 时间线与 `PromptInput`
- 右栏：`Plan`、`Queue`、`Checkpoint`、`Artifact` 和基于 React Flow 的席势图
- 窄屏：开席设置进入 `Sheet`；主内容用「席间 / 论势 / 结案」切换
- 旧席、分享和公堂共用新的结构化结案 Artifact

详细视觉规则见 `docs/design-system.md`。

## 维护注意

- 新步骤必须先扩展 `turnStepSchema`、检查点 reducer、SSE schema 与数据库约束。
- 不得在 token 流中提前写入 transcript；只提交完整发言。
- 不得恢复客户端自行拼装服务端已完成状态的旧模式。
- Skill frontmatter 或来源变化后必须运行 `pnpm run build:skills`。
- 数据库迁移尚未应用的环境不能宣称 durable turn 已上线。
