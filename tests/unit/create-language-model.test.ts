import { beforeEach, describe, expect, it, vi } from "vitest";

const createAnthropic = vi.hoisted(() => vi.fn());
const createOpenAI = vi.hoisted(() => vi.fn());
const createOpenAICompatible = vi.hoisted(() => vi.fn());

vi.mock("@ai-sdk/anthropic", () => ({ createAnthropic }));
vi.mock("@ai-sdk/openai", () => ({ createOpenAI }));
vi.mock("@ai-sdk/openai-compatible", () => ({ createOpenAICompatible }));

import { createLanguageModel } from "@/lib/llm/create-language-model";

describe("createLanguageModel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates an Anthropic model", () => {
    const selectModel = vi.fn(() => ({ provider: "anthropic" }));
    createAnthropic.mockReturnValue(selectModel);

    expect(createLanguageModel({ kind: "anthropic", apiKey: "k", provider: "anthropic" }, "claude-test")).toEqual({
      provider: "anthropic",
    });
    expect(createAnthropic).toHaveBeenCalledWith({ apiKey: "k" });
    expect(selectModel).toHaveBeenCalledWith("claude-test");
  });

  it("uses the native OpenAI provider for OpenAI credentials", () => {
    const selectModel = vi.fn(() => ({ provider: "openai" }));
    createOpenAI.mockReturnValue(selectModel);

    expect(
      createLanguageModel(
        { kind: "openai_compat", apiKey: "k", baseURL: "https://api.openai.test/v1", provider: "openai" },
        "gpt-test"
      )
    ).toEqual({ provider: "openai" });
    expect(createOpenAI).toHaveBeenCalledWith({ apiKey: "k", baseURL: "https://api.openai.test/v1" });
  });

  it("uses the compatible provider for other BYOK backends", () => {
    const selectModel = vi.fn(() => ({ provider: "openrouter" }));
    createOpenAICompatible.mockReturnValue(selectModel);

    expect(
      createLanguageModel(
        { kind: "openai_compat", apiKey: "k", baseURL: "https://openrouter.test/api/v1", provider: "openrouter" },
        "vendor/model"
      )
    ).toEqual({ provider: "openrouter" });
    expect(createOpenAICompatible).toHaveBeenCalledWith({
      name: "openrouter",
      apiKey: "k",
      baseURL: "https://openrouter.test/api/v1",
    });
    expect(selectModel).toHaveBeenCalledWith("vendor/model");
  });
});
