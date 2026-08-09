import { beforeEach, describe, expect, it, vi } from "vitest";

const streamText = vi.hoisted(() => vi.fn());
const generateText = vi.hoisted(() => vi.fn());
const createLanguageModel = vi.hoisted(() => vi.fn(() => ({ modelId: "test-model" })));
const jsonSchema = vi.hoisted(() => vi.fn((schema: unknown) => schema));
const objectOutput = vi.hoisted(() => vi.fn((options: unknown) => options));

vi.mock("ai", () => ({
  streamText,
  generateText,
  jsonSchema,
  Output: { object: objectOutput },
}));

vi.mock("@/lib/llm/create-language-model", () => ({ createLanguageModel }));

import { chatComplete, chatToolCall, streamChat } from "@/lib/llm/stream-chat";

const runtime = {
  kind: "openai_compat" as const,
  apiKey: "k",
  baseURL: "https://example.test/v1",
  provider: "openai" as const,
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("streamChat", () => {
  it("streams SDK text and separates system instructions from model messages", async () => {
    streamText.mockReturnValue({
      textStream: (async function* () {
        yield "你";
        yield "好";
      })(),
    });

    const signal = new AbortController().signal;
    const chunks: string[] = [];
    for await (const chunk of streamChat(
      runtime,
      "gpt-test",
      [
        { role: "system", content: "守住本席边界" },
        { role: "user", content: "请发言" },
      ],
      signal
    )) {
      chunks.push(chunk);
    }

    expect(chunks.join("")).toBe("你好");
    expect(createLanguageModel).toHaveBeenCalledWith(runtime, "gpt-test");
    expect(streamText).toHaveBeenCalledWith(
      expect.objectContaining({
        instructions: "守住本席边界",
        messages: [{ role: "user", content: "请发言" }],
        abortSignal: signal,
      })
    );
  });
});

describe("chatComplete", () => {
  it("returns the completed SDK text", async () => {
    generateText.mockResolvedValue({ text: "结论", output: undefined });

    await expect(chatComplete(runtime, "gpt-test", [{ role: "user", content: "请结案" }])).resolves.toBe("结论");
  });
});

describe("chatToolCall", () => {
  it("returns structured output through Output.object", async () => {
    const inputSchema = {
      type: "object" as const,
      properties: { recommendedSkillIds: { type: "array", items: { type: "string" } } },
      required: ["recommendedSkillIds"],
      additionalProperties: false,
    };
    generateText.mockResolvedValue({
      output: { recommendedSkillIds: ["plato-perspective"] },
      text: "已选好。 ",
    });

    await expect(
      chatToolCall(runtime, "gpt-test", [{ role: "user", content: "挑人" }], "recommend_skill_ids", inputSchema, "挑人")
    ).resolves.toEqual({
      input: { recommendedSkillIds: ["plato-perspective"] },
      text: "已选好。",
    });

    expect(jsonSchema).toHaveBeenCalledWith(inputSchema);
    expect(objectOutput).toHaveBeenCalledWith(
      expect.objectContaining({ name: "recommend_skill_ids", description: "挑人" })
    );
  });
});
