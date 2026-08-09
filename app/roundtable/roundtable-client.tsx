"use client";

import { useState } from "react";
import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import { FadeIn, InkReveal } from "@/components/motion-root";
import { RoundtableMainPanel } from "@/components/roundtable/roundtable-main-panel";
import { RoundtableInspector } from "@/components/roundtable/roundtable-inspector";
import { RoundtableReadinessBanner } from "@/components/roundtable/roundtable-readiness-banner";
import { RoundtableSidebar } from "@/components/roundtable/roundtable-sidebar";
import { useRoundtableSession, type SkillOpt } from "@/components/roundtable/use-roundtable-session";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

export function RoundtableClient({
  skills,
  initialTopic,
  resumeSessionId,
  fromShareToken,
  initialSkillIds,
  initialMaxRounds,
}: {
  skills: SkillOpt[];
  initialTopic?: string;
  resumeSessionId?: string;
  fromShareToken?: string;
  initialSkillIds?: string[];
  initialMaxRounds?: number;
}) {
  const session = useRoundtableSession({
    skills,
    initialTopic,
    resumeSessionId,
    fromShareToken,
    initialSkillIds,
    initialMaxRounds,
  });
  const [recommendLoading, setRecommendLoading] = useState(false);
  const [recommendError, setRecommendError] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<"conversation" | "flow" | "artifact">("conversation");

  const handleRecommend = async () => {
    if (!session.topic.trim() || skills.length === 0 || recommendLoading) return;
    setRecommendLoading(true);
    setRecommendError(null);
    try {
      const res = await fetch("/api/roundtable/recommend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: session.topic.trim(), availableSkillIds: skills.map((skill) => skill.skillId) }),
      });
      const data = (await res.json()) as { recommendedSkillIds?: string[]; error?: string };
      if (res.ok && data.recommendedSkillIds?.length) session.setSelectedDirectly(data.recommendedSkillIds);
      else setRecommendError(data.error ?? "推荐失败，请重试。");
    } catch {
      setRecommendError("网络错误，请重试。");
    } finally {
      setRecommendLoading(false);
    }
  };

  const renderSidebar = () => (
    <RoundtableSidebar
      skills={skills}
      topic={session.topic}
      selected={session.selected}
      maxRounds={session.maxRounds}
      mode={session.mode}
      streaming={session.streaming}
      recommendLoading={recommendLoading}
      recommendError={recommendError}
      currentStep={session.currentStep}
      activeTurn={session.activeTurn}
      error={session.error}
      canStartRoundtable={session.canStartRoundtable}
      hasSession={session.hasSession}
      exportMd={session.exportMd}
      state={session.state}
      skillNameRecord={session.skillNameRecord}
      onTopicChange={session.setTopic}
      onToggleSkill={session.toggle}
      onSetSelected={session.setSelectedDirectly}
      onRecommend={handleRecommend}
      onSetMaxRounds={session.setMaxRounds}
      onSetMode={session.setMode}
      onStart={session.startFresh}
      onSeal={session.sealEnd}
      onResume={() => {
        session.clearError();
        session.continueRound();
      }}
      onRefresh={() => {
        session.clearError();
        session.refetch();
      }}
    />
  );

  const renderMain = () => (
    <RoundtableMainPanel
      state={session.state}
      live={session.live}
      streaming={session.streaming}
      error={session.error}
      userDraft={session.userDraft}
      onUserDraftChange={session.setUserDraft}
      onContinue={session.continueRound}
      onSubmit={session.submitVoiceAndContinue}
      onStop={session.cancelStream}
    />
  );

  const renderInspector = (initialTab: "agenda" | "flow" | "artifact" = "agenda", showTabs = true) => (
    <RoundtableInspector
      key={`${initialTab}-${showTabs}`}
      state={session.state}
      activeTurn={session.activeTurn}
      streaming={session.streaming}
      currentStep={session.currentStep}
      initialTab={initialTab}
      showTabs={showTabs}
      className="h-full min-h-0"
      onResume={() => {
        session.clearError();
        session.continueRound();
      }}
    />
  );

  return (
    <FadeIn>
      <InkReveal>
        <RoundtableReadinessBanner readiness={session.readiness} />
        {skills.length === 0 ? (
          <div className="mb-4 rounded-xl bg-destructive/5 px-4 py-3 text-sm text-ink-800 ring-destructive">
            讨论席名录尚未备好，无法点选视角。请待维护者处理后再来，或返回
            <Link href="/" className="text-cinnabar-700 underline">
              序页
            </Link>
            查看说明。
          </div>
        ) : null}
        <div className="overflow-hidden border border-border bg-background/70 lg:grid lg:h-[calc(100svh-13rem)] lg:min-h-[680px] lg:grid-cols-[280px_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] xl:grid-cols-[280px_minmax(0,1fr)_330px]">
          <div className="hidden min-h-0 border-r border-border lg:block">{renderSidebar()}</div>

          <div className="flex min-h-0 min-w-0 flex-col">
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 lg:hidden">
              <div className="min-w-0">
                <p className="truncate font-serif text-base text-foreground">{session.topic}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  第 {Math.max(1, session.state?.round || 1)} / {session.state?.maxRounds ?? session.maxRounds} 轮
                </p>
              </div>
              <Sheet>
                <SheetTrigger render={<Button variant="outline" size="icon-lg" aria-label="开席设置" />}>
                  <SlidersHorizontal className="size-4" />
                </SheetTrigger>
                <SheetContent side="left" className="w-[92vw] max-w-sm gap-0 p-0" showCloseButton>
                  <SheetHeader className="border-b border-border pr-12">
                    <SheetTitle>开席设置</SheetTitle>
                    <SheetDescription>议题、模式、轮次与列席名录</SheetDescription>
                  </SheetHeader>
                  <div className="min-h-0 flex-1 overflow-hidden">{renderSidebar()}</div>
                </SheetContent>
              </Sheet>
            </div>

            <Tabs
              value={mobileView}
              onValueChange={(value) => setMobileView(value as typeof mobileView)}
              className="gap-0 lg:hidden"
            >
              <TabsList variant="line" className="grid h-11 w-full grid-cols-3 border-b border-border px-4">
                <TabsTrigger value="conversation" className="h-10 rounded-none data-active:text-primary">
                  席间
                </TabsTrigger>
                <TabsTrigger value="flow" className="h-10 rounded-none data-active:text-primary">
                  论势
                </TabsTrigger>
                <TabsTrigger value="artifact" className="h-10 rounded-none data-active:text-primary">
                  结案
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="min-h-0 flex-1 lg:hidden">
              {mobileView === "conversation"
                ? renderMain()
                : mobileView === "artifact"
                  ? renderInspector("artifact", false)
                  : renderInspector("flow", false)}
            </div>
            <div className="hidden min-h-0 flex-1 lg:block">{renderMain()}</div>
          </div>

          <div className="hidden min-h-0 border-l border-border xl:block">{renderInspector()}</div>
        </div>
      </InkReveal>
    </FadeIn>
  );
}
