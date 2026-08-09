import { beforeEach, describe, expect, it, vi } from "vitest";

const agentStream = vi.hoisted(() => vi.fn());
const chatComplete = vi.hoisted(() => vi.fn());

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ai")>();
  return {
    ...actual,
    ToolLoopAgent: class ToolLoopAgent {
      stream(options: unknown) {
        return agentStream(options);
      }
    },
    stepCountIs: vi.fn(),
  };
});

vi.mock("@/lib/llm/create-language-model", () => ({ createLanguageModel: vi.fn(() => ({})) }));
vi.mock("@/lib/orchestrator/agents/skill-tools", () => ({ createSkillTools: vi.fn(() => ({})) }));
vi.mock("@/lib/llm/stream-chat", () => ({ chatComplete }));

import { streamParticipantTurn } from "@/lib/orchestrator/agents/participant-agent";

async function drain(gen: AsyncGenerator<unknown, unknown>) {
  const events: unknown[] = [];
  let next = await gen.next();
  while (!next.done) {
    events.push(next.value);
    next = await gen.next();
  }
  return events;
}

describe("participant-agent safety", () => {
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

  it("stops quietly on abort", async () => {
    agentStream.mockRejectedValue(Object.assign(new Error("aborted"), { name: "AbortError" }));
    const controller = new AbortController();
    controller.abort();

    await expect(
      drain(streamParticipantTurn(runtime, "gpt", skill, "记录", "甲", "无新增插话", controller.signal))
    ).resolves.toEqual([]);
  });

  it("repairs output that impersonates the moderator or another seat", async () => {
    agentStream.mockResolvedValue({
      textStream: (async function* () {
        yield "【主持】先替大家总结。";
      })(),
    });
    chatComplete.mockResolvedValue("我只说本席的判断。\n\n**简言之**：回到本席。");

    const events = await drain(streamParticipantTurn(runtime, "gpt", skill, "记录", "甲", "无新增插话", ["甲", "乙"]));

    expect(chatComplete).toHaveBeenCalled();
    expect(events.at(-1)).toEqual({
      type: "turn_complete",
      role: "speaker",
      skillId: "sk1",
      fullText: "我只说本席的判断。\n\n**简言之**：回到本席。",
    });
  });
});
