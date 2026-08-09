import { roundtableStateSchema } from "@/lib/spec/schema";
import type { DispatchStep, RoundtableState, TurnResponseEvent } from "@/lib/spec/schema";
import { saveRoundtableLocalSnapshot } from "@/lib/roundtable/session-storage";
import { STREAM_INTERRUPTED_MESSAGE } from "@/lib/roundtable/run-checkpoint";

export type TurnStreamHandlers = {
  onToken: (role: "moderator" | "speaker", text: string, skillId?: string) => void;
  onTurnComplete: (role: "moderator" | "speaker", fullText: string, skillId?: string) => void;
  onDispatch: (steps: DispatchStep[]) => void;
  onMemory: (text: string) => void;
  onSynthesis: (text: string) => void;
  onError: (message: string) => void;
};

async function responseError(response: Response) {
  const text = await response.text();
  try {
    const data = JSON.parse(text) as { error?: unknown };
    if (typeof data.error === "string") return data.error;
  } catch {
    /* use the stable product message below */
  }
  return "暂时无法推进，请稍后再试。";
}

/** 消费服务端的一次确定步骤；只有 state_complete 才会成为新的本地真相。 */
export async function consumeAdvanceStream(
  state: RoundtableState,
  command: "continue" | "seal",
  handlers: TurnStreamHandlers,
  signal: AbortSignal
): Promise<RoundtableState> {
  const response = await fetch("/api/roundtable/turn", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ state, command }),
    signal,
  });
  if (!response.ok) throw new Error(await responseError(response));

  const reader = response.body?.getReader();
  if (!reader) throw new Error("连接未能建立，请重试。");
  const decoder = new TextDecoder();
  let carry = "";
  let completedState: RoundtableState | null = null;
  let structuredError: string | null = null;

  const handle = (event: TurnResponseEvent) => {
    if (event.type === "token") handlers.onToken(event.role, event.text, event.skillId);
    if (event.type === "turn_complete") handlers.onTurnComplete(event.role, event.fullText, event.skillId);
    if (event.type === "dispatch") handlers.onDispatch(event.steps);
    if (event.type === "memory") handlers.onMemory(event.text);
    if (event.type === "synthesis_complete") handlers.onSynthesis(event.text);
    if (event.type === "state_complete") {
      const parsed = roundtableStateSchema.safeParse(event.state);
      if (!parsed.success) throw new Error("服务端返回的圆桌状态无效，请刷新后重试。");
      completedState = parsed.data;
    }
    if (event.type === "error") {
      structuredError = event.message;
      handlers.onError(event.message);
    }
  };

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");
    carry += decoder.decode(value, { stream: true });
    const blocks = carry.split("\n\n");
    carry = blocks.pop() ?? "";
    for (const block of blocks) {
      const line = block.trim();
      if (!line.startsWith("data:")) continue;
      try {
        handle(JSON.parse(line.slice(5).trim()) as TurnResponseEvent);
      } catch (error) {
        if (error instanceof SyntaxError) continue;
        throw error;
      }
    }
  }

  if (signal.aborted) throw new DOMException("Aborted", "AbortError");
  if (structuredError) throw new Error(structuredError);
  if (!completedState) throw new Error(STREAM_INTERRUPTED_MESSAGE);
  saveRoundtableLocalSnapshot(completedState);
  return completedState;
}

export function saveRoundtableStateLocally(state: RoundtableState) {
  saveRoundtableLocalSnapshot(state);
}

/** 兼容旧席和中断前检查点；网络失败不阻断本地快照。 */
export async function persistRoundtableState(state: RoundtableState) {
  saveRoundtableLocalSnapshot(state);
  try {
    await fetch("/api/roundtable/persist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ state }),
    });
  } catch {
    /* local snapshot remains available */
  }
}
