import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel } from "ai";
import type { LlmRuntime } from "./types";

/**
 * 将已解密的 BYOK 运行时配置映射为 Vercel AI SDK 模型。
 * 凭据只存在于服务端请求内，不进入客户端状态或日志。
 */
export function createLanguageModel(runtime: LlmRuntime, model: string): LanguageModel {
  if (runtime.kind === "anthropic") {
    return createAnthropic({ apiKey: runtime.apiKey })(model);
  }

  if (runtime.provider === "openai") {
    return createOpenAI({ apiKey: runtime.apiKey, baseURL: runtime.baseURL })(model);
  }

  const provider = createOpenAICompatible({
    name: runtime.provider,
    apiKey: runtime.apiKey,
    baseURL: runtime.baseURL,
  });

  return provider(model);
}
