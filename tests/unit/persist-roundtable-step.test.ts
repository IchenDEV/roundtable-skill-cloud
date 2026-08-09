import { describe, expect, it, vi } from "vitest";
import { persistRoundtableStep } from "@/lib/db/persist-roundtable-step";
import type { RoundtableState } from "@/lib/spec/schema";

const state: RoundtableState = {
  sessionId: "1f692e30-8f0c-4fdb-b7de-9a2f3789b113",
  version: 3,
  mode: "discussion",
  topic: "题目",
  round: 1,
  maxRounds: 3,
  phase: "running",
  participantSkillIds: ["skill-a"],
  transcript: [
    {
      id: "2f692e30-8f0c-4fdb-b7de-9a2f3789b113",
      role: "speaker",
      skillId: "skill-a",
      content: "发言",
      round: 1,
      step: "participant",
      ts: "2026-08-10T00:00:00.000Z",
    },
  ],
  moderatorMemory: "",
};

describe("persistRoundtableStep", () => {
  it("commits a versioned idempotent step", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [{ version: 4, replayed: false }], error: null });
    const context = { userId: "u1", supabase: { rpc } } as never;

    await expect(persistRoundtableStep(state, 3, "3f692e30-8f0c-4fdb-b7de-9a2f3789b113", context)).resolves.toBe(4);
    expect(rpc).toHaveBeenCalledWith(
      "persist_roundtable_step",
      expect.objectContaining({
        p_expected_version: 3,
        p_messages: [expect.objectContaining({ message_id: state.transcript[0]?.id, turn_step: "participant" })],
      })
    );
  });

  it("turns optimistic concurrency conflicts into a recoverable product error", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: "roundtable_version_conflict 40001" } });
    const context = { userId: "u1", supabase: { rpc } } as never;

    await expect(persistRoundtableStep(state, 3, "3f692e30-8f0c-4fdb-b7de-9a2f3789b113", context)).rejects.toThrow(
      "另一处推进"
    );
  });
});
