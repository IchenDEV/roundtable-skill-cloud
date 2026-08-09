import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { consumeAdvanceStream, persistRoundtableState } from "@/lib/orchestrator/client/consume-turn-stream";
import type { RoundtableState } from "@/lib/spec/schema";

function createSseResponse(blocks: string[]) {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(controller) {
        for (const block of blocks) controller.enqueue(encoder.encode(block));
        controller.close();
      },
    }),
    { status: 200, headers: { "Content-Type": "text/event-stream" } }
  );
}

describe("consume-turn-stream", () => {
  const fetchMock = vi.fn();
  const state: RoundtableState = {
    sessionId: "1f692e30-8f0c-4fdb-b7de-9a2f3789b113",
    mode: "discussion",
    topic: "题目",
    round: 0,
    maxRounds: 3,
    phase: "running",
    participantSkillIds: ["skill-a"],
    transcript: [],
    moderatorMemory: "",
  };
  const handlers = {
    onToken: vi.fn(),
    onTurnComplete: vi.fn(),
    onDispatch: vi.fn(),
    onMemory: vi.fn(),
    onSynthesis: vi.fn(),
    onError: vi.fn(),
  };

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("returns the server-committed state and dispatches streaming tokens", async () => {
    const completed = { ...state, version: 1, phase: "await_user" as const, round: 1 };
    fetchMock.mockResolvedValue(
      createSseResponse([
        'data: {"type":"token","role":"moderator","text":"收"}\n\n',
        `data: ${JSON.stringify({ type: "state_complete", state: completed })}\n\n`,
        'data: {"type":"done"}\n\n',
      ])
    );

    await expect(consumeAdvanceStream(state, "continue", handlers, new AbortController().signal)).resolves.toEqual(
      completed
    );
    expect(handlers.onToken).toHaveBeenCalledWith("moderator", "收", undefined);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/roundtable/turn",
      expect.objectContaining({ body: JSON.stringify({ state, command: "continue" }) })
    );
  });

  it("extracts product errors from non-ok responses", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: "服务忙" }), { status: 503 }));
    await expect(consumeAdvanceStream(state, "continue", handlers, new AbortController().signal)).rejects.toThrow(
      "服务忙"
    );
  });

  it("rejects a stream that closes before a committed state", async () => {
    fetchMock.mockResolvedValue(createSseResponse(['data: {"type":"token","role":"moderator","text":"半"}\n\n']));
    await expect(consumeAdvanceStream(state, "continue", handlers, new AbortController().signal)).rejects.toThrow(
      "连接中断"
    );
  });

  it("persists a local snapshot without surfacing network failures", async () => {
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    await expect(persistRoundtableState(state)).resolves.toBeUndefined();
  });
});
