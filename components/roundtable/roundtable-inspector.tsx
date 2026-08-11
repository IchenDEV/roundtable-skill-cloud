"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { Check, Circle, Clock3, ListChecks, RotateCcw, Waypoints } from "lucide-react";
import { Checkpoint, CheckpointIcon, CheckpointTrigger } from "@/components/ai-elements/checkpoint";
import {
  Plan,
  PlanAction,
  PlanContent,
  PlanDescription,
  PlanHeader,
  PlanTitle,
  PlanTrigger,
} from "@/components/ai-elements/plan";
import {
  Queue,
  QueueItem,
  QueueItemContent,
  QueueItemIndicator,
  QueueList,
  QueueSection,
  QueueSectionContent,
  QueueSectionLabel,
  QueueSectionTrigger,
} from "@/components/ai-elements/queue";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RoundtableSynthesisArtifact } from "@/components/roundtable/roundtable-synthesis-artifact";
import { deriveTranscriptRounds } from "@/components/roundtable/timeline";
import { getSkillDisplay } from "@/lib/skills/skill-display";
import { phaseInWords } from "@/lib/roundtable/phase-label";
import { cn } from "@/lib/utils";
import type { RoundtableActiveTurn } from "@/lib/roundtable/active-turn";
import type { DispatchStep, RoundtableState } from "@/lib/spec/schema";

const RoundtableSeatFlow = dynamic(
  () => import("@/components/roundtable/roundtable-seat-flow").then((module) => module.RoundtableSeatFlow),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-64 items-center justify-center rounded-xl border border-border">
        <Spinner className="text-primary" />
      </div>
    ),
  }
);

type InspectorTab = "agenda" | "flow" | "artifact";

type Props = {
  state: RoundtableState | null;
  activeTurn: RoundtableActiveTurn;
  streaming: boolean;
  currentStep: string | null;
  className?: string;
  initialTab?: InspectorTab;
  showTabs?: boolean;
  onResume: () => void;
};

function stepLabel(step: DispatchStep) {
  const actor = getSkillDisplay(step.skillId).label;
  const target = step.target ? getSkillDisplay(step.target).label : undefined;
  if (step.action === "attack") return target ? `${actor} 追问 ${target}` : `${actor} 发起质询`;
  if (step.action === "defend") return target ? `${actor} 回应 ${target}` : `${actor} 当席回应`;
  if (step.action === "judge") return target ? `主持评议 ${actor} / ${target}` : "主持评议";
  return `${actor} 陈词`;
}

function checkpointLabel(state: RoundtableState | null) {
  if (!state?.runCheckpoint) return state?.phase === "await_user" ? "轮末已保存" : "暂无执行点";
  if (state.runCheckpoint.nextStep === "moderator_open") return "主持开轮前";
  if (state.runCheckpoint.nextStep === "moderator_wrap") return "主持收束前";
  if (state.runCheckpoint.nextStep === "synthesis") return "结案落笔前";
  const index = state.runCheckpoint.stepIndex ?? 0;
  return `第 ${index + 1} 个席位前`;
}

export function RoundtableInspector({
  state,
  activeTurn,
  streaming,
  currentStep,
  className,
  initialTab = "agenda",
  showTabs = true,
  onResume,
}: Props) {
  const [tab, setTab] = useState<InspectorTab>(initialTab);
  const queue = state?.runCheckpoint?.steps ?? [];
  const queueIndex = state?.runCheckpoint?.stepIndex ?? 0;
  const rounds = useMemo(() => deriveTranscriptRounds(state?.transcript ?? []), [state?.transcript]);
  const activeRound = Math.max(1, (state?.round ?? 0) + (state?.phase === "await_user" ? 0 : 1));
  const completedSkillIds = useMemo(
    () =>
      (state?.transcript ?? [])
        .filter((entry, index) => entry.role === "speaker" && rounds[index] === activeRound && entry.skillId)
        .map((entry) => entry.skillId as string),
    [activeRound, rounds, state?.transcript]
  );

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => setTab(value as InspectorTab)}
      className={cn("gap-0", className)}
      aria-label="圆桌执行状态"
    >
      {showTabs ? (
        <TabsList variant="line" className="grid h-11 w-full grid-cols-3 border-b border-border px-3">
          <TabsTrigger value="agenda" className="h-10 rounded-none font-sans text-sm data-active:text-primary">
            议程
          </TabsTrigger>
          <TabsTrigger value="flow" className="h-10 rounded-none font-sans text-sm data-active:text-primary">
            席势
          </TabsTrigger>
          <TabsTrigger value="artifact" className="h-10 rounded-none font-sans text-sm data-active:text-primary">
            结案
          </TabsTrigger>
        </TabsList>
      ) : null}

      <TabsContent value="agenda" className="min-h-0 overflow-y-auto p-4">
        <div className="flex flex-col gap-4">
          <Plan defaultOpen isStreaming={streaming} className="border-border bg-card">
            <PlanHeader className="p-4">
              <div className="min-w-0">
                <PlanTitle>{streaming ? currentStep || "本席执笔中" : "当前执行"}</PlanTitle>
                <PlanDescription>
                  {state
                    ? `第 ${Math.max(1, state.round + (state.phase === "await_user" ? 0 : 1))} / ${state.maxRounds} 轮 · ${phaseInWords(state.phase)}`
                    : "开席后，这里会显示每个可恢复步骤。"}
                </PlanDescription>
              </div>
              <PlanAction>
                <PlanTrigger />
              </PlanAction>
            </PlanHeader>
            <PlanContent className="border-t border-border px-4 py-3">
              <dl className="grid gap-2 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">当前角色</dt>
                  <dd className="font-medium text-foreground">
                    {activeTurn?.role === "speaker" && activeTurn.skillId
                      ? getSkillDisplay(activeTurn.skillId).label
                      : activeTurn
                        ? "主持"
                        : "候席"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">保存策略</dt>
                  <dd className="inline-flex items-center gap-1 font-medium text-foreground">
                    <Check className="size-3.5 text-success" aria-hidden />
                    完整发言后落盘
                  </dd>
                </div>
              </dl>
            </PlanContent>
          </Plan>

          <Queue className="border-border bg-card shadow-none">
            <QueueSection>
              <QueueSectionTrigger>
                <QueueSectionLabel
                  count={Math.max(0, queue.length - queueIndex)}
                  label="项后续"
                  icon={<ListChecks />}
                />
              </QueueSectionTrigger>
              <QueueSectionContent>
                <QueueList>
                  {queue.length > 0 ? (
                    queue.map((step, index) => {
                      const completed = index < queueIndex;
                      const current = index === queueIndex && streaming;
                      return (
                        <QueueItem key={`${step.skillId}-${step.action ?? "speak"}-${index}`}>
                          <span className="flex items-start gap-2">
                            {current ? (
                              <Spinner className="mt-0.5 size-3.5 text-primary" />
                            ) : completed ? (
                              <Check className="mt-0.5 size-3.5 text-success" />
                            ) : (
                              <QueueItemIndicator className="mt-1" />
                            )}
                            <QueueItemContent completed={completed} className={current ? "text-foreground" : undefined}>
                              {stepLabel(step)}
                            </QueueItemContent>
                          </span>
                        </QueueItem>
                      );
                    })
                  ) : (
                    <QueueItem>
                      <span className="flex items-center gap-2 text-muted-foreground">
                        <Circle className="size-3" />
                        {state?.phase === "await_user" ? "等待席上插话或续轮" : "尚无排定席次"}
                      </span>
                    </QueueItem>
                  )}
                </QueueList>
              </QueueSectionContent>
            </QueueSection>
          </Queue>

          <div>
            <p className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
              <Clock3 className="size-3.5 text-muted-foreground" />
              检查点
            </p>
            <Checkpoint className="text-xs">
              <CheckpointIcon className="text-primary" />
              <CheckpointTrigger
                tooltip="从最后一条完整发言后的步骤继续"
                onClick={onResume}
                disabled={streaming || !state?.runCheckpoint}
                className="h-8 px-2 text-xs"
              >
                <RotateCcw className="size-3.5" />
                {checkpointLabel(state)}
              </CheckpointTrigger>
            </Checkpoint>
          </div>
        </div>
      </TabsContent>

      <TabsContent value="flow" className="min-h-0 overflow-y-auto p-4">
        <div className="mb-3">
          <p className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground">
            <Waypoints className="size-4 text-primary" />
            本轮发言流向
          </p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">只呈现席次与当前流向，不对观点制造评分。</p>
        </div>
        {tab === "flow" ? (
          <RoundtableSeatFlow
            participantIds={state?.participantSkillIds ?? []}
            skillTitle={(id) => getSkillDisplay(id).label}
            currentSkillId={activeTurn?.role === "speaker" ? activeTurn.skillId : undefined}
            moderatorActive={activeTurn?.role === "moderator"}
            completedSkillIds={completedSkillIds}
          />
        ) : null}
      </TabsContent>

      <TabsContent value="artifact" className="min-h-0 overflow-y-auto p-4">
        <RoundtableSynthesisArtifact topic={state?.topic ?? "本席议题"} content={state?.synthesis} />
      </TabsContent>
    </Tabs>
  );
}
