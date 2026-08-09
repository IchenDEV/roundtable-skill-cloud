"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronRight, Circle, Loader2, Mic2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { SessionActionToolbar } from "@/components/roundtable/session-action-toolbar";
import { SessionErrorCard } from "@/components/roundtable/session-error-card";
import { SessionRoundsField } from "@/components/roundtable/session-rounds-field";
import { SessionTopicField } from "@/components/roundtable/session-topic-field";
import { deriveTranscriptRounds } from "@/components/roundtable/timeline";
import { getSkillDisplay } from "@/lib/skills/skill-display";
import type { RoundtableActiveTurn } from "@/lib/roundtable/active-turn";
import type { SkillOpt } from "@/components/roundtable/use-roundtable-session";
import type { RoundtableState } from "@/lib/spec/schema";

const CATEGORY_ORDER = ["军事战略", "政治治国", "哲学思想", "商业投资", "科技理工", "谋略纵横", "其他"];

type Props = {
  skills: SkillOpt[];
  topic: string;
  selected: string[];
  maxRounds: number;
  mode: "discussion" | "debate";
  streaming: boolean;
  recommendLoading: boolean;
  recommendError: string | null;
  currentStep: string | null;
  activeTurn: RoundtableActiveTurn;
  error: string | null;
  canStartRoundtable: boolean;
  hasSession: boolean;
  exportMd: string;
  state: RoundtableState | null;
  skillNameRecord: Record<string, string>;
  onTopicChange: (value: string) => void;
  onToggleSkill: (skillId: string) => void;
  onSetSelected: (skillIds: string[]) => void;
  onRecommend: () => void;
  onSetMaxRounds: (value: number) => void;
  onSetMode: (mode: "discussion" | "debate") => void;
  onStart: () => void;
  onSeal: () => void;
  onResume: () => void;
  onRefresh: () => void;
};

function SeatStatus({ current, completed }: { current?: boolean; completed?: boolean }) {
  if (current) {
    return (
      <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-primary">
        <Mic2 className="size-3" aria-hidden />
        正在发言
      </span>
    );
  }
  if (completed) {
    return (
      <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-success">
        <CheckCircle2 className="size-3" aria-hidden />
        已陈词
      </span>
    );
  }
  return (
    <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-muted-foreground">
      <Circle className="size-2.5" aria-hidden />
      候席
    </span>
  );
}

export function RoundtableSidebar({
  skills,
  topic,
  selected,
  maxRounds,
  mode,
  streaming,
  recommendLoading,
  recommendError,
  currentStep,
  activeTurn,
  error,
  canStartRoundtable,
  hasSession,
  exportMd,
  state,
  skillNameRecord,
  onTopicChange,
  onToggleSkill,
  onSetSelected,
  onRecommend,
  onSetMaxRounds,
  onSetMode,
  onStart,
  onSeal,
  onResume,
  onRefresh,
}: Props) {
  const [openCategories, setOpenCategories] = useState<Set<string>>(() => new Set([CATEGORY_ORDER[0]]));
  const [rosterOpen, setRosterOpen] = useState(!state);
  const groupedSkills = useMemo(() => {
    const groups: Record<string, SkillOpt[]> = {};
    for (const skill of skills) {
      const category = skill.category || "其他";
      if (!groups[category]) groups[category] = [];
      groups[category].push(skill);
    }
    return groups;
  }, [skills]);
  const orderedCategories = useMemo(
    () => CATEGORY_ORDER.filter((category) => groupedSkills[category]?.length > 0),
    [groupedSkills]
  );
  const activeSeatIds = state?.participantSkillIds.length ? state.participantSkillIds : selected;
  const transcriptRounds = useMemo(() => deriveTranscriptRounds(state?.transcript ?? []), [state?.transcript]);
  const visibleRound = Math.max(1, (state?.round ?? 0) + (state?.phase === "await_user" ? 0 : 1));
  const completedThisRound = useMemo(
    () =>
      new Set(
        (state?.transcript ?? [])
          .filter((entry, index) => entry.role === "speaker" && transcriptRounds[index] === visibleRound)
          .map((entry) => entry.skillId)
          .filter((id): id is string => !!id)
      ),
    [state?.transcript, transcriptRounds, visibleRound]
  );

  return (
    <aside className="flex h-full min-h-0 flex-col bg-background/72 font-sans">
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-5">
        <SessionTopicField label="本席议题" value={topic} rows={3} onChange={onTopicChange} />

        <div className="flex items-center justify-between border-y border-border py-2.5 text-sm">
          <ToggleGroup
            value={[mode]}
            onValueChange={(values) => {
              const next = values.at(-1);
              if (next === "discussion" || next === "debate") onSetMode(next);
            }}
            variant="outline"
            size="sm"
            spacing={0}
            aria-label="会谈模式"
          >
            <ToggleGroupItem
              value="discussion"
              aria-label="会谈"
              className="rounded-r-none data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
            >
              会谈
            </ToggleGroupItem>
            <ToggleGroupItem
              value="debate"
              aria-label="辩论"
              className="rounded-l-none data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
            >
              辩论
            </ToggleGroupItem>
          </ToggleGroup>
          <span className="font-serif text-base text-foreground">
            第 {Math.max(1, state?.round || 1)} / {state?.maxRounds ?? maxRounds} 轮
          </span>
        </div>

        <section aria-labelledby="seat-roster-title">
          <div className="mb-2 flex items-center justify-between">
            <h2 id="seat-roster-title" className="text-sm font-medium text-foreground">
              席位
            </h2>
            <button
              type="button"
              onClick={() => setRosterOpen((open) => !open)}
              className="inline-flex min-h-8 items-center gap-1 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted"
            >
              {rosterOpen ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
              {rosterOpen ? "收起选席" : "调整选席"}
            </button>
          </div>

          <div className="divide-y divide-border border-y border-border">
            <div className="flex items-center gap-2.5 py-3">
              <span className="flex size-9 items-center justify-center rounded-full border border-primary/65 font-serif text-primary">
                主
              </span>
              <span>
                <span className="block text-sm font-medium text-foreground">主持</span>
                <span className="block text-[11px] text-muted-foreground">引导与收束</span>
              </span>
              <SeatStatus current={activeTurn?.role === "moderator"} completed={!!state?.transcript.length} />
            </div>
            {activeSeatIds.map((skillId) => {
              const display = getSkillDisplay(skillId);
              const skill = skills.find((candidate) => candidate.skillId === skillId);
              return (
                <div key={skillId} className="flex items-center gap-2.5 py-3">
                  <span className="flex size-9 items-center justify-center rounded-full border border-primary/65 font-serif text-sm text-primary">
                    {display.label.slice(0, 1)}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-foreground">{display.label}</span>
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {skill?.category || "列席视角"}
                    </span>
                  </span>
                  <SeatStatus
                    current={activeTurn?.role === "speaker" && activeTurn.skillId === skillId}
                    completed={completedThisRound.has(skillId)}
                  />
                </div>
              );
            })}
            {activeSeatIds.length === 0 ? (
              <p className="py-4 text-xs leading-5 text-muted-foreground">从下方名录选择至少一个视角入席。</p>
            ) : null}
          </div>
        </section>

        {rosterOpen ? (
          <section className="flex flex-col gap-2" aria-labelledby="skill-picker-title">
            <div className="flex items-center justify-between gap-2">
              <h2 id="skill-picker-title" className="text-sm font-medium text-foreground">
                列席名录
              </h2>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={streaming || recommendLoading || !topic.trim() || skills.length === 0}
                onClick={onRecommend}
                className="text-xs text-primary"
              >
                {recommendLoading ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
                推荐
              </Button>
            </div>
            {recommendError ? <p className="text-xs text-destructive">{recommendError}</p> : null}
            <div className="flex flex-col gap-1">
              {orderedCategories.map((category) => {
                const categorySkills = groupedSkills[category] ?? [];
                const isOpen = openCategories.has(category);
                const selectedCount = categorySkills.filter((skill) => selected.includes(skill.skillId)).length;
                return (
                  <div key={category} className="border-b border-border/70 pb-1 last:border-b-0">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenCategories((previous) => {
                          const next = new Set(previous);
                          if (next.has(category)) next.delete(category);
                          else next.add(category);
                          return next;
                        })
                      }
                      className="flex min-h-9 w-full items-center justify-between rounded-md px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <span className="flex items-center gap-1.5">
                        {isOpen ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
                        {category}
                      </span>
                      <span>
                        {selectedCount ? `${selectedCount} / ${categorySkills.length}` : categorySkills.length}
                      </span>
                    </button>
                    {isOpen ? (
                      <div className="flex flex-col gap-1 pb-2 pl-2">
                        {categorySkills.map((skill) => {
                          const display = getSkillDisplay(skill.skillId);
                          const checked = selected.includes(skill.skillId);
                          return (
                            <label
                              key={skill.skillId}
                              className="group flex min-h-10 cursor-pointer items-center gap-2 rounded-md px-2 hover:bg-muted"
                              title={display.brief}
                            >
                              <Checkbox checked={checked} onCheckedChange={() => onToggleSkill(skill.skillId)} />
                              <span className="min-w-0 flex-1 truncate text-xs text-foreground">{display.label}</span>
                              <span className="truncate text-[10px] text-muted-foreground">{skill.category}</span>
                            </label>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </section>
        ) : null}

        <div className="flex items-center justify-between gap-3 border-t border-border pt-4 text-xs">
          <SessionRoundsField label="议定轮次" value={maxRounds} onChange={onSetMaxRounds} />
          {streaming ? (
            <span className="inline-flex items-center gap-1.5 text-primary" aria-live="polite">
              <Loader2 className="size-3.5 animate-spin" />
              {currentStep || "执笔中"}
            </span>
          ) : null}
        </div>

        <SessionErrorCard
          error={error}
          canResume={!!state && (!!state.runCheckpoint || state.transcript.length > 0)}
          resumeLabel="从检查点续席"
          onResume={onResume}
          onRefresh={onRefresh}
        />
      </div>

      <div className="border-t border-border bg-background px-4 py-3">
        <SessionActionToolbar
          state={state}
          exportMd={exportMd}
          streaming={streaming}
          canStart={canStartRoundtable && skills.length > 0 && selected.length > 0}
          canSeal={hasSession && state?.phase !== "done"}
          startLabel={state ? "另起新席" : "开席"}
          sealLabel="钤印结案"
          skillNameRecord={skillNameRecord}
          onStart={onStart}
          onSeal={onSeal}
        />
        {state?.participantSkillIds.length === 0 && selected.length > 0 ? (
          <button
            type="button"
            onClick={() => onSetSelected([])}
            className="mt-2 text-xs text-muted-foreground underline underline-offset-2"
          >
            清空当前勾选
          </button>
        ) : null}
      </div>
    </aside>
  );
}
