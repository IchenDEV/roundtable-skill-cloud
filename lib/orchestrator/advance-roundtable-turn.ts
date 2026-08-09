import { persistRoundtableStep } from "@/lib/db/persist-roundtable-step";
import type { ResolvedLlm } from "@/lib/llm/types";
import type { ServerUserContext } from "@/lib/server/request-context";
import type { AdvanceTurnRequest, TurnResponseEvent } from "@/lib/spec/schema";
import type { SkillManifest } from "@/lib/skills/types";
import {
  applyTurnOutcome,
  collectTurnOutcome,
  prepareStateForAdvance,
  requestForPreparedState,
} from "./advance-roundtable-state";
import { runSingleTurn } from "./run-single-turn";

type AdvanceRoundtableTurnParams = {
  request: AdvanceTurnRequest;
  manifest: SkillManifest;
  resolved: ResolvedLlm;
  userContext: ServerUserContext | null;
  signal?: AbortSignal;
};

export async function* advanceRoundtableTurn({
  request,
  manifest,
  resolved,
  userContext,
  signal,
}: AdvanceRoundtableTurnParams): AsyncGenerator<TurnResponseEvent> {
  const prepared = prepareStateForAdvance(request);
  const turnRequest = requestForPreparedState(prepared);
  const buffered: TurnResponseEvent[] = [];

  for await (const event of runSingleTurn({ request: turnRequest, manifest, resolved, signal })) {
    if (event.type === "done") continue;
    buffered.push(event);
    yield event;
  }

  if (signal?.aborted) return;

  let next = applyTurnOutcome(prepared, turnRequest.step, collectTurnOutcome(buffered));
  const expectedVersion = prepared.version ?? 0;
  const idempotencyKey = prepared.runCheckpoint?.idempotencyKey;
  if (!idempotencyKey) throw new Error("圆桌执行点缺少幂等标识，请重新开始本轮。");

  if (userContext) {
    const version = await persistRoundtableStep(next, expectedVersion, idempotencyKey, userContext);
    next = { ...next, version };
  } else {
    next = { ...next, version: expectedVersion + 1 };
  }

  yield { type: "state_complete", state: next };
  yield { type: "done" };
}
