"use client";

import { MessageSquareText, Play } from "lucide-react";
import {
  PromptInput,
  PromptInputBody,
  PromptInputButton,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
} from "@/components/ai-elements/prompt-input";
import type { RoundtableState } from "@/lib/spec/schema";

type Props = {
  value: string;
  phase: RoundtableState["phase"];
  streaming: boolean;
  error: string | null;
  onChange: (value: string) => void;
  onContinue: () => void;
  onSubmit: (value?: string) => void;
  onStop: () => void;
};

export function RoundtableComposer({ value, phase, streaming, error, onChange, onContinue, onSubmit, onStop }: Props) {
  const canInterject = phase === "await_user" && !streaming;
  const status = streaming ? "streaming" : error ? "error" : "ready";

  return (
    <div className="border-t border-border bg-background/95 p-3 backdrop-blur-sm sm:p-4">
      <PromptInput
        className="[&_[data-slot=input-group]]:rounded-xl [&_[data-slot=input-group]]:border-border [&_[data-slot=input-group]]:bg-card [&_[data-slot=input-group]]:shadow-[0_8px_30px_rgba(54,43,29,0.06)]"
        onSubmit={(message) => {
          if (!canInterject) return;
          onSubmit(message.text);
        }}
      >
        <PromptInputBody>
          <PromptInputTextarea
            value={value}
            onChange={(event) => onChange(event.currentTarget.value)}
            disabled={!canInterject}
            aria-label="席间插话"
            placeholder={
              streaming
                ? "本席正在发言，可随时停止…"
                : canInterject
                  ? "补充事实、追问某席，或调整下一轮方向…"
                  : "本轮进行中，轮末即可插话…"
            }
            className="min-h-14 px-3 pt-3 font-serif text-sm leading-7 sm:min-h-16"
          />
        </PromptInputBody>
        <PromptInputFooter className="border-t border-border/60 px-2.5 py-2">
          <PromptInputTools>
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <MessageSquareText className="size-3.5" aria-hidden />
              席间插话
            </span>
            {canInterject ? (
              <PromptInputButton type="button" tooltip="不插话，直接进入下一轮" onClick={onContinue} className="ml-1">
                <Play className="size-3.5" />
                直接续轮
              </PromptInputButton>
            ) : null}
          </PromptInputTools>
          <PromptInputSubmit
            status={status}
            onStop={streaming ? onStop : undefined}
            disabled={!streaming && (!canInterject || !value.trim())}
            className="size-9 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90"
          />
        </PromptInputFooter>
      </PromptInput>
    </div>
  );
}
