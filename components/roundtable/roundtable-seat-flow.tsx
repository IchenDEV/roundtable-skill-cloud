"use client";

import { memo, useMemo } from "react";
import type { EdgeTypes, NodeProps, NodeTypes } from "@xyflow/react";
import { Canvas } from "@/components/ai-elements/canvas";
import { Edge } from "@/components/ai-elements/edge";
import { Node, NodeContent } from "@/components/ai-elements/node";
import { cn } from "@/lib/utils";

type SeatNodeData = {
  label: string;
  status: "current" | "completed" | "waiting";
  moderator?: boolean;
};

type Props = {
  participantIds: string[];
  skillTitle: (id: string) => string;
  currentSkillId?: string;
  moderatorActive?: boolean;
  completedSkillIds: string[];
};

const SeatNode = memo(function SeatNode({ data }: NodeProps) {
  const seat = data as unknown as SeatNodeData;
  return (
    <Node
      handles={{ source: !!seat.moderator, target: !seat.moderator }}
      className={cn(
        "w-28 rounded-lg border-border bg-card shadow-none",
        seat.status === "current" && "border-primary bg-primary/5 ring-2 ring-primary/15"
      )}
    >
      <NodeContent className="flex items-center gap-2 p-2.5">
        <span
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-full border font-serif text-xs",
            seat.status === "current" ? "border-primary text-primary" : "border-border text-muted-foreground"
          )}
        >
          {seat.moderator ? "主" : seat.label.slice(0, 1)}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-xs font-medium text-foreground">{seat.label}</span>
          <span className="block text-[10px] text-muted-foreground">
            {seat.status === "current" ? "当前" : seat.status === "completed" ? "已陈词" : "候席"}
          </span>
        </span>
      </NodeContent>
    </Node>
  );
});

const nodeTypes: NodeTypes = { seat: SeatNode };
const edgeTypes: EdgeTypes = { animated: Edge.Animated, temporary: Edge.Temporary };

export function RoundtableSeatFlow({
  participantIds,
  skillTitle,
  currentSkillId,
  moderatorActive,
  completedSkillIds,
}: Props) {
  const { nodes, edges } = useMemo(() => {
    const spacing = 100;
    const centerY = Math.max(0, ((participantIds.length - 1) * spacing) / 2);
    const nextNodes = [
      {
        id: "moderator",
        position: { x: 0, y: centerY },
        type: "seat",
        data: {
          label: "主持",
          moderator: true,
          status: moderatorActive ? "current" : "completed",
        } satisfies SeatNodeData,
      },
      ...participantIds.map((skillId, index) => ({
        id: skillId,
        position: { x: 220, y: index * spacing },
        type: "seat",
        data: {
          label: skillTitle(skillId),
          status:
            currentSkillId === skillId ? "current" : completedSkillIds.includes(skillId) ? "completed" : "waiting",
        } satisfies SeatNodeData,
      })),
    ];

    const nextEdges = participantIds.map((skillId) => ({
      id: `moderator-${skillId}`,
      source: "moderator",
      target: skillId,
      type: currentSkillId === skillId || (moderatorActive && !currentSkillId) ? "animated" : "temporary",
      style: { stroke: currentSkillId === skillId ? "var(--primary)" : "var(--border)", strokeWidth: 1.25 },
    }));

    return { nodes: nextNodes, edges: nextEdges };
  }, [completedSkillIds, currentSkillId, moderatorActive, participantIds, skillTitle]);

  if (participantIds.length === 0) {
    return <p className="px-4 py-12 text-center text-xs text-muted-foreground">列席确定后，席势图会在这里显影。</p>;
  }

  return (
    <div className="h-64 overflow-hidden rounded-xl border border-border bg-background" aria-label="本轮发言流向图">
      <Canvas
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        panOnScroll={false}
        zoomOnScroll={false}
        preventScrolling={false}
        fitViewOptions={{ padding: 0.28 }}
        proOptions={{ hideAttribution: true }}
      />
    </div>
  );
}
