import path from "node:path";
import { stepCountIs, ToolLoopAgent } from "ai";
import type { LlmRuntime } from "../../llm/types";
import type { StreamEvent } from "../../spec/schema";
import type { SkillManifest } from "../../skills/types";
import { createLanguageModel } from "../../llm/create-language-model";
import { chatComplete } from "../../llm/stream-chat";
import { createSkillTools } from "./skill-tools";
import { buildDebateUserMessage, buildSystemPrompt, buildUserMessage } from "./participant-prompt";
import { hasParticipantBoundaryViolation } from "./role-guard";

type SkillRow = SkillManifest["skills"][0];

function isAbortSignalLike(value: unknown): value is AbortSignal {
  return typeof value === "object" && value !== null && "aborted" in value;
}

function isAbortError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return err.name === "AbortError" || /abort/i.test(err.message);
}

/* ------------------------------------------------------------------ */
/*  Skill 目录解析（沙箱在 skills/ 下）                                 */
/* ------------------------------------------------------------------ */

const SKILL_SOURCE_ROOTS = ["skills", "skills-superman/skills"].map((root) =>
  path.resolve(/* turbopackIgnore: true */ process.cwd(), root)
);

function resolveSkillDir(dirPath: string): string {
  const abs = path.resolve(/* turbopackIgnore: true */ process.cwd(), dirPath);
  const isAllowed = SKILL_SOURCE_ROOTS.some((root) => abs === root || abs.startsWith(root + path.sep));
  if (!isAllowed) {
    throw new Error(`Skill path traversal blocked: ${dirPath}`);
  }
  return abs;
}

/* ------------------------------------------------------------------ */
/*  Streaming bridge: Vercel AI SDK ToolLoopAgent → StreamEvent        */
/* ------------------------------------------------------------------ */

async function* streamToolAgent(
  runtime: LlmRuntime,
  model: string,
  skill: SkillRow,
  userContent: string,
  displayName: string,
  participantNames: string[],
  signal?: AbortSignal
): AsyncGenerator<StreamEvent> {
  const absDir = resolveSkillDir(skill.dirPath);
  const tools = createSkillTools(absDir);

  const agent = new ToolLoopAgent({
    model: createLanguageModel(runtime, model),
    tools,
    instructions: `${buildSystemPrompt(displayName)}\n\n先静默读取 SKILL.md，并只在确有必要时继续查阅本席目录内的参考材料。工具调用过程不写进席上发言。`,
    stopWhen: stepCountIs(12),
    maxOutputTokens: 8192,
  });

  let fullText = "";

  try {
    const result = await agent.stream({ prompt: userContent, abortSignal: signal });

    for await (const text of result.textStream) {
      if (text) {
        fullText += text;
        yield { type: "token", role: "speaker", skillId: skill.skillId, text };
      }
    }
  } catch (err) {
    if (signal?.aborted || isAbortError(err)) {
      return;
    }
    const message = err instanceof Error ? err.message : "Agent execution failed";
    throw new Error(`[${skill.skillId}] ${message}`);
  }

  if (signal?.aborted) return;

  if (hasParticipantBoundaryViolation(fullText, displayName, participantNames)) {
    const repaired = (
      await chatComplete(
        runtime,
        model,
        [
          {
            role: "system",
            content: `${buildSystemPrompt(displayName)}\n\n补充硬约束：绝不允许输出任何「【...】」或「某人：」式标签；绝不允许代主持人或其他列席发言。`,
          },
          {
            role: "user",
            content: `${userContent}\n\n你刚才的草稿越界了，因为它出现了冒充主持/他席或伪造说话人标签的写法。请保留本席观点，直接重写为一段合规发言。只输出最终稿，不要解释。\n\n需修正的草稿：\n${fullText}`,
          },
        ],
        signal
      )
    ).trim();

    if (!hasParticipantBoundaryViolation(repaired, displayName, participantNames) && repaired) {
      fullText = repaired;
    }
  }

  yield {
    type: "turn_complete",
    role: "speaker",
    skillId: skill.skillId,
    fullText: fullText.trim(),
  };
}

/* ------------------------------------------------------------------ */
/*  Public API                                                         */
/* ------------------------------------------------------------------ */

/** 讨论模式列席代理 */
export async function* streamParticipantTurn(
  runtime: LlmRuntime,
  model: string,
  skill: SkillRow,
  formattedTranscript: string,
  displayName: string,
  userInterjectionNote: string,
  participantNamesOrSignal?: string[] | AbortSignal,
  signal?: AbortSignal
): AsyncGenerator<StreamEvent> {
  const participantNames = Array.isArray(participantNamesOrSignal) ? participantNamesOrSignal : [];
  const actualSignal = isAbortSignalLike(participantNamesOrSignal) ? participantNamesOrSignal : signal;
  const userContent = buildUserMessage(formattedTranscript, displayName, userInterjectionNote);
  yield* streamToolAgent(runtime, model, skill, userContent, displayName, participantNames, actualSignal);
}

/** 辩论模式列席代理 */
export async function* streamDebateParticipantTurn(
  runtime: LlmRuntime,
  model: string,
  skill: SkillRow,
  formattedTranscript: string,
  displayName: string,
  userInterjectionNote: string,
  action?: "attack" | "defend",
  target?: string,
  directive?: string,
  participantNamesOrSignal?: string[] | AbortSignal,
  signal?: AbortSignal
): AsyncGenerator<StreamEvent> {
  const participantNames = Array.isArray(participantNamesOrSignal) ? participantNamesOrSignal : [];
  const actualSignal = isAbortSignalLike(participantNamesOrSignal) ? participantNamesOrSignal : signal;
  const userContent = buildDebateUserMessage(
    formattedTranscript,
    displayName,
    userInterjectionNote,
    action,
    target,
    directive
  );
  yield* streamToolAgent(runtime, model, skill, userContent, displayName, participantNames, actualSignal);
}
