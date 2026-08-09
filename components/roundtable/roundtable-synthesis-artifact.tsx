"use client";

import { useState } from "react";
import { Check, Copy, Download, ScrollText } from "lucide-react";
import {
  Artifact,
  ArtifactAction,
  ArtifactActions,
  ArtifactContent,
  ArtifactDescription,
  ArtifactHeader,
  ArtifactTitle,
} from "@/components/ai-elements/artifact";
import { MessageResponse } from "@/components/ai-elements/message";
import { triggerMarkdownDownload } from "@/lib/roundtable/export-markdown";

type Props = {
  topic: string;
  content?: string;
};

export function RoundtableSynthesisArtifact({ topic, content }: Props) {
  const [copied, setCopied] = useState(false);

  if (!content) {
    return (
      <div className="flex min-h-72 flex-col items-center justify-center gap-3 px-6 text-center text-muted-foreground">
        <ScrollText className="size-8" aria-hidden />
        <div>
          <p className="font-serif text-base text-foreground">结案尚未落笔</p>
          <p className="mt-1 text-xs leading-5">走完议定轮次或点击「钤印结案」，即可得到结构化成果。</p>
        </div>
      </div>
    );
  }

  return (
    <Artifact className="rounded-xl border-border bg-card shadow-none">
      <ArtifactHeader className="bg-muted/45">
        <div className="min-w-0">
          <ArtifactTitle className="font-serif text-base">结案</ArtifactTitle>
          <ArtifactDescription className="mt-0.5 truncate">{topic}</ArtifactDescription>
        </div>
        <ArtifactActions>
          <ArtifactAction
            tooltip={copied ? "已抄录" : "抄录结案"}
            label="抄录结案"
            icon={copied ? Check : Copy}
            onClick={async () => {
              await navigator.clipboard.writeText(content);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1600);
            }}
          />
          <ArtifactAction
            tooltip="下载 Markdown"
            label="下载 Markdown"
            icon={Download}
            onClick={() => triggerMarkdownDownload(topic, content)}
          />
        </ArtifactActions>
      </ArtifactHeader>
      <ArtifactContent className="max-h-[calc(100svh-15rem)] px-5 py-4">
        <MessageResponse className="prose-roundtable font-serif leading-8">{content}</MessageResponse>
      </ArtifactContent>
    </Artifact>
  );
}
