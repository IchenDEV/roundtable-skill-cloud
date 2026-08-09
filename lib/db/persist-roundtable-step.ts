import "server-only";
import type { RoundtableState } from "@/lib/spec/schema";
import type { ServerUserContext } from "@/lib/server/request-context";

export async function persistRoundtableStep(
  state: RoundtableState,
  expectedVersion: number,
  idempotencyKey: string,
  ctx: ServerUserContext
): Promise<number> {
  if (!state.sessionId) return expectedVersion;

  const messages = state.transcript.map((entry, position_idx) => ({
    message_id: entry.id ?? null,
    role: entry.role,
    skill_id: entry.skillId ?? null,
    content: entry.content,
    content_hash: entry.contentHashSnapshot ?? null,
    round_no: entry.round ?? null,
    turn_step: entry.step ?? null,
    position_idx,
  }));

  const { data, error } = await ctx.supabase.rpc("persist_roundtable_step", {
    p_session_id: state.sessionId,
    p_expected_version: expectedVersion,
    p_idempotency_key: idempotencyKey,
    p_topic: state.topic,
    p_mode: state.mode,
    p_participant_skill_ids: state.participantSkillIds,
    p_max_rounds: state.maxRounds,
    p_current_round: state.round,
    p_phase: state.phase,
    p_moderator_memory: state.moderatorMemory,
    p_synthesis: state.synthesis ?? null,
    p_run_checkpoint: state.runCheckpoint ?? null,
    p_messages: messages,
  });

  if (error) {
    if (/version_conflict|40001/i.test(error.message)) {
      throw new Error("这席已在另一处推进，请刷新旧席后继续。");
    }
    console.error("persist roundtable step", error.message);
    throw new Error("本步已经生成，但旧席落笔失败，请重试本步。");
  }

  const row = Array.isArray(data) ? data[0] : data;
  const version = Number((row as { version?: unknown } | null)?.version);
  return Number.isSafeInteger(version) && version >= 0 ? version : expectedVersion + 1;
}
