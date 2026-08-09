import "server-only";
import type { RoundtableState, TranscriptEntry } from "../spec/schema";
import { roundtablePhaseSchema, roundtableRunCheckpointSchema, turnStepSchema } from "../spec/schema";
import type { SessionListItem } from "../roundtable/session-types";
import type { ServerUserContext } from "../server/request-context";

export type { SessionListItem };

function parsePhase(raw: string) {
  const p = roundtablePhaseSchema.safeParse(raw);
  return p.success ? p.data : ("done" as const);
}

function rowToTranscript(
  rows: {
    message_id: string | null;
    role: string;
    skill_id: string | null;
    content: string;
    content_hash: string | null;
    round_no: number | null;
    turn_step: string | null;
    created_at: string;
  }[]
): TranscriptEntry[] {
  return rows.map((r) => {
    const role =
      r.role === "moderator" || r.role === "speaker" || r.role === "system" || r.role === "user" ? r.role : "system";
    return {
      id: r.message_id ?? undefined,
      role,
      skillId: r.skill_id ?? undefined,
      content: r.content,
      contentHashSnapshot: r.content_hash ?? undefined,
      round: r.round_no ?? undefined,
      step: turnStepSchema.safeParse(r.turn_step).success ? turnStepSchema.parse(r.turn_step) : undefined,
      ts: r.created_at,
    };
  });
}

function parseRunCheckpoint(raw: unknown): RoundtableState["runCheckpoint"] {
  const parsed = roundtableRunCheckpointSchema.safeParse(raw);
  return parsed.success ? parsed.data : undefined;
}

export type ListSessionsResult = { ok: true; sessions: SessionListItem[] } | { ok: false; reason: "query_failed" };

export async function listRoundtableSessions(ctx: ServerUserContext): Promise<ListSessionsResult> {
  const { supabase, userId } = ctx;
  const { data, error } = await supabase
    .from("roundtable_sessions")
    .select("id, topic, phase, current_round, max_rounds, updated_at, created_at")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(100);

  if (error) {
    console.error("list sessions", error.message);
    return { ok: false, reason: "query_failed" };
  }

  return {
    ok: true,
    sessions: (data ?? []).map((r) => ({
      id: r.id,
      topic: r.topic,
      phase: r.phase,
      currentRound: r.current_round,
      maxRounds: r.max_rounds,
      updatedAt: r.updated_at,
      createdAt: r.created_at,
    })),
  };
}

export async function getRoundtableSessionState(
  ctx: ServerUserContext,
  sessionId: string
): Promise<RoundtableState | null> {
  const { supabase, userId } = ctx;
  const { data: sess, error: sErr } = await supabase
    .from("roundtable_sessions")
    .select(
      "id, topic, mode, participant_skill_ids, max_rounds, current_round, phase, moderator_memory, synthesis, run_checkpoint, version"
    )
    .eq("id", sessionId)
    .eq("user_id", userId)
    .maybeSingle();

  if (sErr || !sess) {
    if (sErr) console.error("get session", sErr.message);
    return null;
  }

  const { data: msgs, error: mErr } = await supabase
    .from("roundtable_messages")
    .select("message_id, role, skill_id, content, content_hash, round_no, turn_step, created_at")
    .eq("session_id", sessionId)
    .order("position_idx", { ascending: true });

  if (mErr) {
    console.error("get messages", mErr.message);
    return null;
  }

  return {
    sessionId: sess.id,
    version: sess.version ?? 0,
    mode: sess.mode === "debate" ? ("debate" as const) : ("discussion" as const),
    topic: sess.topic,
    round: sess.current_round,
    maxRounds: sess.max_rounds,
    phase: parsePhase(sess.phase),
    participantSkillIds: sess.participant_skill_ids ?? [],
    transcript: rowToTranscript(msgs ?? []),
    moderatorMemory: sess.moderator_memory ?? "",
    synthesis: sess.synthesis ?? undefined,
    runCheckpoint: parseRunCheckpoint(sess.run_checkpoint),
  };
}

export async function getReplayedRoundtableStep(
  ctx: ServerUserContext,
  sessionId: string,
  idempotencyKey: string
): Promise<RoundtableState | null> {
  const { data, error } = await ctx.supabase
    .from("roundtable_sessions")
    .select("last_idempotency_key")
    .eq("id", sessionId)
    .eq("user_id", ctx.userId)
    .maybeSingle();

  if (error) {
    console.error("get step replay", error.message);
    return null;
  }
  if (data?.last_idempotency_key !== idempotencyKey) return null;
  return getRoundtableSessionState(ctx, sessionId);
}

export async function deleteRoundtableSession(ctx: ServerUserContext, sessionId: string): Promise<boolean> {
  const { supabase, userId } = ctx;
  const { error } = await supabase.from("roundtable_sessions").delete().eq("id", sessionId).eq("user_id", userId);
  if (error) {
    console.error("delete session", error.message);
    return false;
  }
  return true;
}
