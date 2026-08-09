import { z } from "zod";
import {
  BYOK_PROVIDERS,
  MAX_CONTENT_HASH_SNAPSHOT_CHARS,
  MAX_ERROR_STRING_CHARS,
  MAX_MODERATOR_MEMORY_CHARS,
  MAX_PARTICIPANT_SKILL_IDS,
  MAX_ROUND_ROUNDS,
  MAX_SKILL_ID_LENGTH,
  MAX_SYNTHESIS_CHARS,
  MAX_TOPIC_LENGTH,
  MAX_TRANSCRIPT_ENTRIES,
  MAX_TRANSCRIPT_ENTRY_CHARS,
} from "./constants";

export const byokProviderSchema = z.enum(BYOK_PROVIDERS);

export const turnStepSchema = z.enum([
  "moderator_open",
  "participant",
  "moderator_judge",
  "moderator_wrap",
  "synthesis",
]);

export type TurnStep = z.infer<typeof turnStepSchema>;

export const transcriptEntrySchema = z.object({
  id: z.string().uuid().optional(),
  role: z.enum(["moderator", "speaker", "system", "user"]),
  skillId: z.string().max(MAX_SKILL_ID_LENGTH).optional(),
  content: z.string().max(MAX_TRANSCRIPT_ENTRY_CHARS),
  contentHashSnapshot: z.string().max(MAX_CONTENT_HASH_SNAPSHOT_CHARS).optional(),
  round: z.number().int().nonnegative().max(MAX_ROUND_ROUNDS).optional(),
  step: turnStepSchema.optional(),
  ts: z.string().max(64),
});

export type TranscriptEntry = z.infer<typeof transcriptEntrySchema>;

export const roundtableModeSchema = z.enum(["discussion", "debate"]);

export const roundtablePhaseSchema = z.enum(["idle", "running", "await_user", "synthesis", "done", "error"]);

export const debateActionSchema = z.enum(["attack", "defend", "judge"]);

export type DebateAction = z.infer<typeof debateActionSchema>;

export const dispatchStepSchema = z.object({
  action: debateActionSchema.optional(),
  skillId: z.string().max(MAX_SKILL_ID_LENGTH),
  target: z.string().max(MAX_SKILL_ID_LENGTH).optional(),
  directive: z.string().max(1000).optional(),
});

export type DispatchStep = z.infer<typeof dispatchStepSchema>;

export const roundtableRunCheckpointSchema = z.object({
  kind: z.enum(["round", "synthesis"]),
  nextStep: turnStepSchema,
  idempotencyKey: z.string().uuid().optional(),
  steps: z.array(dispatchStepSchema).max(64).optional(),
  stepIndex: z.number().int().nonnegative().max(200).optional(),
  message: z.string().max(MAX_ERROR_STRING_CHARS).optional(),
  updatedAt: z.string().max(64),
});

export type RoundtableRunCheckpoint = z.infer<typeof roundtableRunCheckpointSchema>;

export const roundtableStateSchema = z
  .object({
    sessionId: z.string().uuid().optional(),
    version: z.number().int().nonnegative().optional(),
    mode: roundtableModeSchema.default("discussion"),
    topic: z.string().min(1).max(MAX_TOPIC_LENGTH),
    round: z.number().int().nonnegative(),
    maxRounds: z.number().int().positive(),
    phase: roundtablePhaseSchema,
    participantSkillIds: z.array(z.string().max(MAX_SKILL_ID_LENGTH)).max(MAX_PARTICIPANT_SKILL_IDS),
    transcript: z.array(transcriptEntrySchema).max(MAX_TRANSCRIPT_ENTRIES),
    moderatorMemory: z.string().max(MAX_MODERATOR_MEMORY_CHARS),
    userCommand: z.enum(["stop"]).optional(),
    synthesis: z.string().max(MAX_SYNTHESIS_CHARS).optional(),
    error: z.string().max(MAX_ERROR_STRING_CHARS).optional(),
    runCheckpoint: roundtableRunCheckpointSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.maxRounds > MAX_ROUND_ROUNDS) {
      ctx.addIssue({
        code: "too_big",
        origin: "number",
        message: `maxRounds 不可超过 ${MAX_ROUND_ROUNDS}`,
        path: ["maxRounds"],
        maximum: MAX_ROUND_ROUNDS,
        inclusive: true,
      });
    }
  });

export type RoundtableState = z.infer<typeof roundtableStateSchema>;

export const streamEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("token"),
    role: z.enum(["moderator", "speaker"]),
    skillId: z.string().optional(),
    text: z.string(),
  }),
  z.object({
    type: z.literal("turn_complete"),
    role: z.enum(["moderator", "speaker"]),
    skillId: z.string().optional(),
    fullText: z.string(),
  }),
  z.object({ type: z.literal("round_complete"), round: z.number() }),
  z.object({ type: z.literal("synthesis_complete"), text: z.string() }),
  z.object({ type: z.literal("error"), message: z.string() }),
  z.object({ type: z.literal("done") }),
]);

export type StreamEvent = z.infer<typeof streamEventSchema>;

export const turnRequestSchema = z.object({
  state: roundtableStateSchema,
  step: turnStepSchema,
  skillId: z.string().max(MAX_SKILL_ID_LENGTH).optional(),
  target: z.string().max(MAX_SKILL_ID_LENGTH).optional(),
  directive: z.string().max(1000).optional(),
  action: debateActionSchema.optional(),
});

export type TurnRequest = z.infer<typeof turnRequestSchema>;

export const advanceTurnRequestSchema = z.object({
  state: roundtableStateSchema,
  command: z.enum(["continue", "seal"]).default("continue"),
});

export type AdvanceTurnRequest = z.infer<typeof advanceTurnRequestSchema>;

export const turnResponseEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("token"),
    role: z.enum(["moderator", "speaker"]),
    skillId: z.string().optional(),
    text: z.string(),
  }),
  z.object({
    type: z.literal("turn_complete"),
    role: z.enum(["moderator", "speaker"]),
    skillId: z.string().optional(),
    fullText: z.string(),
  }),
  z.object({
    type: z.literal("dispatch"),
    steps: z.array(dispatchStepSchema),
  }),
  z.object({ type: z.literal("memory"), text: z.string() }),
  z.object({ type: z.literal("synthesis_complete"), text: z.string() }),
  z.object({ type: z.literal("state_complete"), state: roundtableStateSchema }),
  z.object({ type: z.literal("error"), message: z.string() }),
  z.object({ type: z.literal("done") }),
]);

export type TurnResponseEvent = z.infer<typeof turnResponseEventSchema>;

export const userCredentialInputSchema = z.object({
  provider: byokProviderSchema,
  apiKey: z.string().min(8),
  label: z.string().max(120).optional(),
  apiBaseUrl: z.string().max(512).optional(),
  defaultModel: z.string().max(120).optional(),
});
