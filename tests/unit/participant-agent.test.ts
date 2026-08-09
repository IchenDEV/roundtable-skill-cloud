import { beforeEach, describe, expect, it, vi } from "vitest";

const agentStream = vi.hoisted(() => vi.fn());
const agentConstructor = vi.hoisted(() => vi.fn());
const stepCountIs = vi.hoisted(() => vi.fn((count: number) => ({ count })));
const createSkillTools = vi.hoisted(() => vi.fn(() => ({ file_read: {}, list_files: {} })));
const createLanguageModel = vi.hoisted(() => vi.fn(() => ({ modelId: "test-model" })));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ai")>();
  return {
    ...actual,
    stepCountIs,
    ToolLoopAgent: class ToolLoopAgent {
      constructor(options: unknown) {
        agentConstructor(options);
      }

      stream(options: unknown) {
        return agentStream(options);
      }
    },
  };
});

vi.mock("@/lib/llm/create-language-model", () => ({ createLanguageModel }));
vi.mock("@/lib/orchestrator/agents/skill-tools", () => ({ createSkillTools }));

import { streamDebateParticipantTurn, streamParticipantTurn } from "@/lib/orchestrator/agents/participant-agent";

async function drain(gen: AsyncGenerator<unknown, unknown>) {
  const events: unknown[] = [];
  let next = await gen.next();
  while (!next.done) {
    events.push(next.value);
    next = await gen.next();
  }
  return events;
}

function textStream(...chunks: string[]) {
  return {
    textStream: (async function* () {
      for (const chunk of chunks) yield chunk;
    })(),
  };
}

describe("participant-agent", () => {
  const runtime = { kind: "openai_compat" as const, apiKey: "k", baseURL: "https://x", provider: "openai" as const };
  const skill = {
    skillId: "sk1",
    name: "甲",
    description: "",
    contentHash: "h",
    dirPath: "skills/paul-graham-perspective",
    entryPath: "skills/paul-graham-perspective/SKILL.md",
    category: "哲学思想",
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("streams visible SDK text and forwards the abort signal", async () => {
    agentStream.mockResolvedValue(textStream("你", "好"));
    const signal = new AbortController().signal;

    const events = await drain(streamParticipantTurn(runtime, "gpt", skill, "记录", "甲", "无新增插话", signal));

    expect(createLanguageModel).toHaveBeenCalledWith(runtime, "gpt");
    expect(createSkillTools).toHaveBeenCalledWith(expect.stringMatching(/skills[\\/]+paul-graham-perspective$/));
    expect(agentConstructor).toHaveBeenCalledWith(
      expect.objectContaining({
        instructions: expect.stringContaining("先静默读取 SKILL.md"),
        stopWhen: { count: 12 },
      })
    );
    expect(agentStream).toHaveBeenCalledWith(expect.objectContaining({ abortSignal: signal }));
    expect(events).toEqual([
      { type: "token", role: "speaker", skillId: "sk1", text: "你" },
      { type: "token", role: "speaker", skillId: "sk1", text: "好" },
      { type: "turn_complete", role: "speaker", skillId: "sk1", fullText: "你好" },
    ]);
  });

  it("accepts the checked-in skills-superman source root", async () => {
    const supermanSkill = {
      ...skill,
      skillId: "sk2",
      dirPath: "skills-superman/skills/camus-perspective",
      entryPath: "skills-superman/skills/camus-perspective/SKILL.md",
    };
    agentStream.mockResolvedValue(textStream("荒诞并不取消行动。"));

    const events = await drain(streamParticipantTurn(runtime, "gpt", supermanSkill, "记录", "加缪", "无新增插话"));

    expect(createSkillTools).toHaveBeenCalledWith(
      expect.stringMatching(/skills-superman[\\/]+skills[\\/]+camus-perspective$/)
    );
    expect(events.at(-1)).toEqual({
      type: "turn_complete",
      role: "speaker",
      skillId: "sk2",
      fullText: "荒诞并不取消行动。",
    });
  });

  it("builds a debate prompt for attack turns", async () => {
    agentStream.mockResolvedValue(textStream("我质疑这个前提。"));

    await drain(
      streamDebateParticipantTurn(runtime, "gpt", skill, "记录", "甲", "无新增插话", "attack", "乙", "驳其前提")
    );

    expect(agentStream).toHaveBeenCalledWith(expect.objectContaining({ prompt: expect.stringMatching(/乙|驳其前提/) }));
  });

  it("throws a skill-scoped error on non-abort failures", async () => {
    agentStream.mockRejectedValue(new Error("boom"));

    await expect(
      drain(streamDebateParticipantTurn(runtime, "gpt", skill, "记录", "甲", "无新增插话", "attack", "乙", "驳其前提"))
    ).rejects.toThrow("[sk1] boom");
  });
});
