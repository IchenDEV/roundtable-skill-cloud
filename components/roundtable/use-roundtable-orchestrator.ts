"use client";

import { useCallback, useRef, useState } from "react";
import {
  consumeAdvanceStream,
  persistRoundtableState,
  saveRoundtableStateLocally,
} from "@/lib/orchestrator/client/consume-turn-stream";
import { prepareStateForAdvance, requestForPreparedState } from "@/lib/orchestrator/advance-roundtable-state";
import {
  buildModeratorActiveTurn,
  buildParticipantActiveTurn,
  type RoundtableActiveTurn,
} from "@/lib/roundtable/active-turn";
import { markStateInterrupted, STREAM_INTERRUPTED_MESSAGE } from "@/lib/roundtable/run-checkpoint";
import type { DispatchStep, RoundtableState, TurnRequest } from "@/lib/spec/schema";

function isAbortError(error: unknown): boolean {
  if (error instanceof DOMException) return error.name === "AbortError";
  if (!(error instanceof Error)) return false;
  return error.name === "AbortError" || /abort/i.test(error.message);
}

function formatDebateStepLabel(step: DispatchStep) {
  if (step.action === "attack") return step.target ? `${step.skillId} 追打 ${step.target}` : `${step.skillId} 发起质询`;
  if (step.action === "defend") return step.target ? `${step.skillId} 回应 ${step.target}` : `${step.skillId} 当场应答`;
  if (step.action === "judge") return step.target ? `主持插刀：判 ${step.skillId} vs ${step.target}` : "主持插刀";
  return step.skillId;
}

function labelForTurn(request: TurnRequest) {
  if (request.step === "moderator_open") return "主持开场";
  if (request.step === "moderator_wrap") return "主持整理";
  if (request.step === "synthesis") return "整理结案";
  if (request.step === "moderator_judge") return formatDebateStepLabel(request as DispatchStep);
  return request.state.mode === "debate"
    ? formatDebateStepLabel(request as DispatchStep)
    : (request.skillId ?? "列席发言");
}

function activeTurnForRequest(request: TurnRequest): RoundtableActiveTurn {
  const dispatch = {
    skillId: request.skillId ?? "",
    target: request.target,
    directive: request.directive,
    action: request.action,
  };
  if (request.step === "participant") return buildParticipantActiveTurn(dispatch);
  return buildModeratorActiveTurn(request.step, request.step === "moderator_judge" ? dispatch : undefined);
}

export type OrchestratorCallbacks = {
  onStateChange: (state: RoundtableState) => void;
  onToken: (role: "moderator" | "speaker", text: string, skillId?: string) => void;
  onTurnComplete: () => void;
  onRoundComplete: () => void;
  onError: (message: string) => void;
};

export function useRoundtableOrchestrator() {
  const [streaming, setStreaming] = useState(false);
  const [currentStep, setCurrentStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeTurn, setActiveTurn] = useState<RoundtableActiveTurn>(null);
  const controllerRef = useRef<AbortController | null>(null);

  const cancelStream = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setStreaming(false);
    setCurrentStep(null);
    setActiveTurn(null);
  }, []);

  const execute = useCallback(
    async (state: RoundtableState, command: "continue" | "seal", callbacks: OrchestratorCallbacks) => {
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      const { signal } = controller;
      let current = prepareStateForAdvance({ state, command });

      setStreaming(true);
      setError(null);
      callbacks.onStateChange(current);
      saveRoundtableStateLocally(current);
      await persistRoundtableState(current);

      try {
        let nextCommand = command;
        for (;;) {
          if (signal.aborted) return;
          const turn = requestForPreparedState(current);
          setCurrentStep(labelForTurn(turn));
          setActiveTurn(activeTurnForRequest(turn));

          current = await consumeAdvanceStream(
            current,
            nextCommand,
            {
              onToken: callbacks.onToken,
              onTurnComplete: () => callbacks.onTurnComplete(),
              onDispatch: () => {},
              onMemory: () => {},
              onSynthesis: () => callbacks.onTurnComplete(),
              onError: (message) => {
                throw new Error(message);
              },
            },
            signal
          );
          callbacks.onStateChange(current);

          if (current.phase === "await_user" || current.phase === "done") {
            callbacks.onRoundComplete();
            return;
          }
          nextCommand = "continue";
        }
      } catch (caught) {
        if (signal.aborted || isAbortError(caught)) return;
        const message = caught instanceof Error ? caught.message : STREAM_INTERRUPTED_MESSAGE;
        current = markStateInterrupted(current, message);
        setError(message);
        callbacks.onStateChange(current);
        saveRoundtableStateLocally(current);
        await persistRoundtableState(current);
        callbacks.onError(message);
      } finally {
        if (controllerRef.current === controller) {
          controllerRef.current = null;
          setStreaming(false);
          setCurrentStep(null);
          setActiveTurn(null);
        }
      }
    },
    []
  );

  const runRound = useCallback(
    (state: RoundtableState, callbacks: OrchestratorCallbacks) => execute(state, "continue", callbacks),
    [execute]
  );
  const runSynthesis = useCallback(
    (state: RoundtableState, callbacks: OrchestratorCallbacks) => execute(state, "seal", callbacks),
    [execute]
  );
  const clearError = useCallback(() => setError(null), []);

  return { streaming, currentStep, activeTurn, error, clearError, runRound, runSynthesis, cancelStream };
}
