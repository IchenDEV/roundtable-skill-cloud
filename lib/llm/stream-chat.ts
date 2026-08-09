import { generateText, jsonSchema, Output, streamText } from "ai";
import { createLanguageModel } from "./create-language-model";
import type { LlmRuntime } from "./types";

export type Msg = { role: "system" | "user" | "assistant"; content: string };

function toAiPrompt(messages: Msg[]) {
  const instructions = messages
    .filter((message) => message.role === "system")
    .map((message) => message.content)
    .join("\n\n");
  const modelMessages = messages
    .filter((message): message is Msg & { role: "user" | "assistant" } => message.role !== "system")
    .map(({ role, content }) => ({ role, content }));

  return { instructions: instructions || undefined, messages: modelMessages };
}

type ToolSchema = {
  type: "object";
  properties: Record<string, unknown>;
  required?: string[];
  additionalProperties?: boolean;
};

type ToolCallResult = {
  input: unknown;
  text: string;
};

export async function* streamChat(
  runtime: LlmRuntime,
  model: string,
  messages: Msg[],
  signal?: AbortSignal
): AsyncGenerator<string> {
  const prompt = toAiPrompt(messages);
  const result = streamText({
    model: createLanguageModel(runtime, model),
    ...prompt,
    maxOutputTokens: 8192,
    abortSignal: signal,
  });

  for await (const text of result.textStream) {
    if (text) yield text;
  }
}

export async function chatComplete(
  runtime: LlmRuntime,
  model: string,
  messages: Msg[],
  signal?: AbortSignal
): Promise<string> {
  const prompt = toAiPrompt(messages);
  const result = await generateText({
    model: createLanguageModel(runtime, model),
    ...prompt,
    maxOutputTokens: 8192,
    abortSignal: signal,
  });

  return result.text;
}

export async function chatToolCall(
  runtime: LlmRuntime,
  model: string,
  messages: Msg[],
  toolName: string,
  inputSchema: ToolSchema,
  description: string,
  signal?: AbortSignal
): Promise<ToolCallResult> {
  const schema = jsonSchema<unknown>(inputSchema as Parameters<typeof jsonSchema>[0]);
  const prompt = toAiPrompt(messages);
  const result = await generateText({
    model: createLanguageModel(runtime, model),
    ...prompt,
    maxOutputTokens: 4096,
    output: Output.object({ schema, name: toolName, description }),
    abortSignal: signal,
  });

  return { input: result.output, text: result.text.trim() };
}
