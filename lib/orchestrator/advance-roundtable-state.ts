import {
  checkpointForStep,
  createRoundCheckpoint,
  createSynthesisCheckpoint,
  markStateRunning,
} from "@/lib/roundtable/run-checkpoint";
import type {
  AdvanceTurnRequest,
  DispatchStep,
  RoundtableState,
  TurnRequest,
  TurnResponseEvent,
  TurnStep,
} from "@/lib/spec/schema";

export type TurnOutcome = {
  fullText: string;
  dispatch?: DispatchStep[];
  memory?: string;
  synthesis?: string;
};

function now() {
  return new Date().toISOString();
}

function messageId() {
  return crypto.randomUUID();
}

function defaultRoundSteps(state: RoundtableState): DispatchStep[] {
  return state.participantSkillIds.map((skillId) => ({ skillId }));
}

export function prepareStateForAdvance(request: AdvanceTurnRequest): RoundtableState {
  const { state, command } = request;
  if (command === "seal") {
    const checkpoint =
      state.runCheckpoint?.kind === "synthesis"
        ? {
            ...state.runCheckpoint,
            idempotencyKey: state.runCheckpoint.idempotencyKey ?? crypto.randomUUID(),
          }
        : createSynthesisCheckpoint();
    return markStateRunning({ ...state, userCommand: "stop" }, checkpoint);
  }

  const checkpoint = state.runCheckpoint
    ? {
        ...state.runCheckpoint,
        idempotencyKey: state.runCheckpoint.idempotencyKey ?? crypto.randomUUID(),
      }
    : createRoundCheckpoint("moderator_open");
  return markStateRunning({ ...state, userCommand: undefined }, checkpoint);
}

export function requestForPreparedState(state: RoundtableState): TurnRequest {
  const checkpoint = state.runCheckpoint;
  if (!checkpoint) throw new Error("圆桌执行点缺失，请重新开始本轮。");

  const step = checkpoint.nextStep;
  const dispatch = checkpoint.steps?.[checkpoint.stepIndex ?? 0];
  if ((step === "participant" || step === "moderator_judge") && !dispatch) {
    throw new Error("圆桌调度队列已失效，请重新开始本轮。");
  }

  return {
    state,
    step,
    skillId: dispatch?.skillId,
    target: dispatch?.target,
    directive: dispatch?.directive,
    action: dispatch?.action,
  };
}

export function collectTurnOutcome(events: TurnResponseEvent[]): TurnOutcome {
  const outcome: TurnOutcome = { fullText: "" };
  for (const event of events) {
    if (event.type === "turn_complete") outcome.fullText = event.fullText;
    if (event.type === "dispatch") outcome.dispatch = event.steps;
    if (event.type === "memory") outcome.memory = event.text;
    if (event.type === "synthesis_complete") outcome.synthesis = event.text;
  }
  return outcome;
}

export function applyTurnOutcome(state: RoundtableState, step: TurnStep, outcome: TurnOutcome): RoundtableState {
  const round = state.round + 1;
  const checkpoint = state.runCheckpoint;
  const steps = checkpoint?.steps ?? defaultRoundSteps(state);
  const stepIndex = checkpoint?.stepIndex ?? 0;

  if (step === "synthesis") {
    return {
      ...state,
      phase: "done",
      synthesis: outcome.synthesis ?? outcome.fullText,
      runCheckpoint: undefined,
      userCommand: undefined,
      error: undefined,
    };
  }

  if (step === "moderator_wrap") {
    return {
      ...state,
      round,
      phase: "await_user",
      moderatorMemory: outcome.memory || state.moderatorMemory,
      transcript: [
        ...state.transcript,
        {
          id: messageId(),
          role: "moderator",
          content: outcome.fullText,
          round,
          step,
          ts: now(),
        },
      ],
      runCheckpoint: undefined,
      userCommand: undefined,
      error: undefined,
    };
  }

  if (step === "moderator_open") {
    const nextSteps = state.mode === "debate" && outcome.dispatch?.length ? outcome.dispatch : defaultRoundSteps(state);
    return {
      ...state,
      transcript: [
        ...state.transcript,
        {
          id: messageId(),
          role: "moderator",
          content: outcome.fullText,
          round,
          step,
          ts: now(),
        },
      ],
      runCheckpoint: checkpointForStep(nextSteps, 0),
      error: undefined,
    };
  }

  const dispatch = steps[stepIndex];
  const isParticipant = step === "participant";
  return {
    ...state,
    transcript: [
      ...state.transcript,
      {
        id: messageId(),
        role: isParticipant ? "speaker" : "moderator",
        skillId: isParticipant ? dispatch?.skillId : undefined,
        content: outcome.fullText,
        round,
        step,
        ts: now(),
      },
    ],
    runCheckpoint: checkpointForStep(steps, stepIndex + 1),
    error: undefined,
  };
}
