"use client";

import { memo, useMemo } from "react";
import { AudioWaveform, CheckCircle2, CircleUserRound } from "lucide-react";
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { cn } from "@/lib/utils";
import type { RoundtableState, TranscriptEntry } from "@/lib/spec/schema";

type LiveTokens = {
  role: "moderator" | "speaker";
  skillId?: string;
  text: string;
} | null;

type Props = {
  transcript: TranscriptEntry[];
  participantIds: string[];
  skillTitle: (id: string) => string;
  liveTokens: LiveTokens;
  round: number;
  maxRounds: number;
  mode: RoundtableState["mode"];
  className?: string;
};

function legacyRounds(transcript: TranscriptEntry[]) {
  let moderatorCount = 0;
  return transcript.map((entry) => {
    if (entry.role === "moderator") moderatorCount += 1;
    return Math.max(1, Math.ceil(moderatorCount / 2));
  });
}

export function deriveTranscriptRounds(transcript: TranscriptEntry[]) {
  const fallback = legacyRounds(transcript);
  let lastKnown = 1;

  return transcript.map((entry, index) => {
    if (typeof entry.round === "number" && entry.round > 0) {
      lastKnown = entry.round;
      return entry.round;
    }

    const inferred = Math.max(lastKnown, fallback[index] ?? 1);
    lastKnown = inferred;
    return inferred;
  });
}

function timeLabel(ts: string) {
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false }).format(date);
}

function sealText(label: string) {
  if (label === "主持") return "主";
  if (label === "席上（你）") return "我";
  return label.slice(0, 2);
}

const TimelineEntry = memo(function TimelineEntry({
  content,
  label,
  timestamp,
  isLive,
  isUser,
}: {
  content: string;
  label: string;
  timestamp?: string;
  isLive?: boolean;
  isUser?: boolean;
}) {
  return (
    <Message
      from={isUser ? "user" : "assistant"}
      className={cn(
        "max-w-none gap-0 border-b border-border/70 py-6 last:border-b-0",
        isLive && "border-l-2 border-l-primary pl-4",
        isUser && "ml-0"
      )}
    >
      <div className="flex items-start gap-3 sm:gap-4">
        <div
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-full border font-serif text-sm text-primary",
            isLive ? "border-primary bg-primary/6" : "border-primary/65 bg-background"
          )}
          aria-hidden
        >
          {sealText(label)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex min-h-7 flex-wrap items-center gap-x-2 gap-y-1 font-sans">
            <span className="font-medium text-foreground">{label}</span>
            {timestamp ? <time className="text-xs text-muted-foreground">{timeLabel(timestamp)}</time> : null}
            {isLive ? (
              <span
                className="ml-auto inline-flex items-center gap-1.5 text-xs font-medium text-primary"
                aria-live="polite"
              >
                <AudioWaveform className="size-3.5" aria-hidden />
                正在发言
              </span>
            ) : (
              <span className="ml-auto inline-flex items-center gap-1 text-xs text-muted-foreground">
                <CheckCircle2 className="size-3.5" aria-hidden />
                已陈词
              </span>
            )}
          </div>
          <MessageContent
            className={cn(
              "w-full max-w-none gap-0 overflow-visible bg-transparent p-0 font-serif text-[15px] leading-8 text-foreground sm:text-base",
              isUser && "ml-0 rounded-none border-l-2 border-border bg-transparent px-4 py-0"
            )}
          >
            {content ? (
              <MessageResponse className="prose-roundtable">{content}</MessageResponse>
            ) : (
              <Shimmer className="font-sans text-sm">正在推演本席观点…</Shimmer>
            )}
          </MessageContent>
        </div>
      </div>
    </Message>
  );
});

export function Timeline({ transcript, skillTitle, liveTokens, round, maxRounds, mode, className }: Props) {
  const rounds = useMemo(() => deriveTranscriptRounds(transcript), [transcript]);
  const roundLabel = mode === "debate" ? "交锋" : "会谈";

  return (
    <Conversation className={cn("min-h-0", className)}>
      <ConversationContent className="gap-0 px-4 py-2 sm:px-8">
        {transcript.map((entry, index) => {
          const entryRound = rounds[index] ?? 1;
          const previousRound = index === 0 ? 0 : (rounds[index - 1] ?? 0);
          const label =
            entry.role === "moderator"
              ? "主持"
              : entry.role === "user"
                ? "席上（你）"
                : entry.skillId
                  ? skillTitle(entry.skillId)
                  : "列席";

          return (
            <div key={entry.id ?? `${entry.ts}-${index}`}>
              {entryRound > previousRound ? (
                <div className="flex items-center gap-3 py-5" aria-label={`第 ${entryRound} 轮`}>
                  <span className="h-px flex-1 bg-border" />
                  <span className="font-serif text-base tracking-[0.16em] text-primary sm:text-lg">
                    第 {entryRound} 轮 · {roundLabel}
                  </span>
                  <span className="h-px flex-1 bg-border" />
                </div>
              ) : null}
              <TimelineEntry
                content={entry.content}
                label={label}
                timestamp={entry.ts}
                isUser={entry.role === "user"}
              />
            </div>
          );
        })}

        {liveTokens ? (
          <TimelineEntry
            content={liveTokens.text}
            label={
              liveTokens.role === "moderator" ? "主持" : liveTokens.skillId ? skillTitle(liveTokens.skillId) : "列席"
            }
            isLive
          />
        ) : null}

        {transcript.length === 0 && !liveTokens ? (
          <ConversationEmptyState
            className="min-h-[420px]"
            icon={<CircleUserRound className="size-8" />}
            title="席位尚静"
            description="在开席设置中写下议题、选择列席，然后开始第一轮。"
          />
        ) : null}

        {round >= maxRounds && transcript.length > 0 ? (
          <p className="py-6 text-center font-sans text-xs text-muted-foreground">议定轮次已走完，可钤印结案。</p>
        ) : null}
      </ConversationContent>
      <ConversationScrollButton className="bottom-3 z-10 size-9 bg-background/95" />
    </Conversation>
  );
}
