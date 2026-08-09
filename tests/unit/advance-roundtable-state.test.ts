import { describe, expect, it, vi } from "vitest";
import {
  applyTurnOutcome,
  prepareStateForAdvance,
  requestForPreparedState,
} from "@/lib/orchestrator/advance-roundtable-state";
import type { RoundtableState } from "@/lib/spec/schema";

const baseState: RoundtableState = {
  sessionId: "1f692e30-8f0c-4fdb-b7de-9a2f3789b113",
  version: 0,
  mode: "discussion",
  topic: "题目",
  round: 0,
  maxRounds: 3,
  phase: "running",
  participantSkillIds: ["skill-a", "skill-b"],
  transcript: [],
  moderatorMemory: "",
};

describe("advance-roundtable-state", () => {
  it("creates a durable moderator checkpoint before a fresh round", () => {
    const prepared = prepareStateForAdvance({ state: baseState, command: "continue" });

    expect(prepared.runCheckpoint).toEqual(
      expect.objectContaining({ kind: "round", nextStep: "moderator_open", idempotencyKey: expect.any(String) })
    );
    expect(requestForPreparedState(prepared).step).toBe("moderator_open");
  });

  it("upgrades a legacy checkpoint with an idempotency key", () => {
    const prepared = prepareStateForAdvance({
      state: {
        ...baseState,
        runCheckpoint: {
          kind: "round",
          nextStep: "moderator_wrap",
          steps: [{ skillId: "skill-a" }],
          stepIndex: 1,
          updatedAt: "2026-08-09T00:00:00.000Z",
        },
      },
      command: "continue",
    });

    expect(prepared.runCheckpoint).toEqual(
      expect.objectContaining({ nextStep: "moderator_wrap", idempotencyKey: expect.any(String) })
    );
  });

  it("moves from moderator open through each seat to wrap", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-10T00:00:00.000Z"));
    let state = prepareStateForAdvance({ state: baseState, command: "continue" });

    state = applyTurnOutcome(state, "moderator_open", { fullText: "开席" });
    expect(state.runCheckpoint?.nextStep).toBe("participant");
    expect(requestForPreparedState(state).skillId).toBe("skill-a");

    state = applyTurnOutcome(state, "participant", { fullText: "甲言" });
    expect(requestForPreparedState(state).skillId).toBe("skill-b");

    state = applyTurnOutcome(state, "participant", { fullText: "乙言" });
    expect(state.runCheckpoint?.nextStep).toBe("moderator_wrap");

    state = applyTurnOutcome(state, "moderator_wrap", { fullText: "收束", memory: "记住争点" });
    expect(state).toEqual(
      expect.objectContaining({ round: 1, phase: "await_user", moderatorMemory: "记住争点", runCheckpoint: undefined })
    );
    expect(state.transcript.map((entry) => entry.content)).toEqual(["开席", "甲言", "乙言", "收束"]);
    expect(state.transcript.every((entry) => entry.round === 1 && entry.id)).toBe(true);
    vi.useRealTimers();
  });

  it("uses the moderator dispatch in debate mode and seals into synthesis", () => {
    const prepared = prepareStateForAdvance({ state: { ...baseState, mode: "debate" }, command: "continue" });
    const debated = applyTurnOutcome(prepared, "moderator_open", {
      fullText: "开辩",
      dispatch: [{ action: "attack", skillId: "skill-b", target: "skill-a", directive: "追定义" }],
    });
    expect(requestForPreparedState(debated)).toEqual(
      expect.objectContaining({ step: "participant", skillId: "skill-b", target: "skill-a", action: "attack" })
    );

    const sealing = prepareStateForAdvance({ state: debated, command: "seal" });
    expect(requestForPreparedState(sealing).step).toBe("synthesis");
    const done = applyTurnOutcome(sealing, "synthesis", { fullText: "", synthesis: "结案" });
    expect(done).toEqual(expect.objectContaining({ phase: "done", synthesis: "结案", runCheckpoint: undefined }));
  });
});
