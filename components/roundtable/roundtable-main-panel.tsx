"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, ShieldCheck } from "lucide-react";
import { RoundtableComposer } from "@/components/roundtable/roundtable-composer";
import { Timeline } from "@/components/roundtable/timeline";
import { getSkillDisplay } from "@/lib/skills/skill-display";
import type { RoundtableState } from "@/lib/spec/schema";

type LiveTokens = { role: "moderator" | "speaker"; skillId?: string; text: string } | null;

type Props = {
  state: RoundtableState | null;
  live: LiveTokens;
  streaming: boolean;
  error: string | null;
  userDraft: string;
  onUserDraftChange: (value: string) => void;
  onContinue: () => void;
  onSubmit: (value?: string) => void;
  onStop: () => void;
};

export function RoundtableMainPanel({
  state,
  live,
  streaming,
  error,
  userDraft,
  onUserDraftChange,
  onContinue,
  onSubmit,
  onStop,
}: Props) {
  const [memoryOpen, setMemoryOpen] = useState(false);

  return (
    <section
      className="flex min-h-[620px] min-w-0 flex-col bg-background/55 lg:h-full lg:min-h-0"
      aria-label="席间会谈记录"
    >
      {state ? (
        <div className="shrink-0 border-b border-border px-4 sm:px-6">
          <div className="flex h-11 flex-wrap items-center justify-between gap-2">
            <p className="inline-flex items-center gap-2 text-sm text-success">
              <ShieldCheck className="size-4" aria-hidden />
              {streaming ? "完整发言后自动保存" : "本轮已保存，可安全离席"}
            </p>
            {state.moderatorMemory ? (
              <button
                type="button"
                onClick={() => setMemoryOpen((open) => !open)}
                className="inline-flex min-h-8 items-center gap-1 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                {memoryOpen ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
                主持手记
              </button>
            ) : null}
          </div>
          {memoryOpen && state.moderatorMemory ? (
            <p className="mb-3 border-l-2 border-primary/45 pl-3 font-serif text-xs leading-6 text-muted-foreground">
              {state.moderatorMemory}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="min-h-0 flex-1">
        <Timeline
          transcript={state?.transcript ?? []}
          participantIds={state?.participantSkillIds ?? []}
          skillTitle={(id) => getSkillDisplay(id).label}
          liveTokens={live}
          round={state?.round ?? 0}
          maxRounds={state?.maxRounds ?? 3}
          mode={state?.mode ?? "discussion"}
          className="h-full"
        />
      </div>

      {state ? (
        <RoundtableComposer
          value={userDraft}
          phase={state.phase}
          streaming={streaming}
          error={error}
          onChange={onUserDraftChange}
          onContinue={onContinue}
          onSubmit={onSubmit}
          onStop={onStop}
        />
      ) : null}
    </section>
  );
}
