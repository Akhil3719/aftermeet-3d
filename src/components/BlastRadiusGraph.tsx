"use client";

import React, { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  Background,
  Controls,
  MarkerType,
  ReactFlow,
  type Edge,
  type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Box, CheckCircle2, Eye, Network } from "lucide-react";
import { computeGraphLayout } from "@/lib/orchestrator";
import type {
  CriticalPathImpact,
  Task,
  TaskActionPayload,
} from "@/types/vachan";

const BlastRadius3D = dynamic(
  () => import("@/components/BlastRadius3D").then((m) => m.BlastRadius3D),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[580px] items-center justify-center rounded-2xl border border-sky-500/20 bg-[#07080D] font-mono text-xs text-sky-300">
        Initializing 3D Spatial WebGL Scene...
      </div>
    ),
  }
);

interface BlastRadiusGraphProps {
  tasks: Task[];
  criticalPathImpact: CriticalPathImpact;
  simulatedNowIso: string;
  onTaskAction: (taskId: string, payload: TaskActionPayload) => Promise<void>;
  onInspectWhy: (task: Task) => void;
}

export function BlastRadiusGraph({
  tasks,
  criticalPathImpact,
  simulatedNowIso,
  onTaskAction,
  onInspectWhy,
}: BlastRadiusGraphProps) {
  const [graphMode, setGraphMode] = useState<"3d" | "2d">("3d");
  const impactedSet = useMemo(
    () => new Set(criticalPathImpact.impactedTaskIds),
    [criticalPathImpact.impactedTaskIds]
  );

  const nowMs = Date.parse(simulatedNowIso);

  const unconfirmedEdges = useMemo(() => {
    const list: { childId: string; parentId: string; childText: string }[] = [];
    for (const t of tasks) {
      for (const e of t.dependency_edges) {
        if (!e.confirmed) {
          list.push({
            childId: t.id,
            parentId: e.parent_id,
            childText: t.text,
          });
        }
      }
    }
    return list;
  }, [tasks]);

  const { nodes, edges } = useMemo(() => {
    const positions = computeGraphLayout(tasks);
    const byId = new Map(tasks.map((t) => [t.id, t]));

    const rfNodes: Node[] = tasks.map((task) => {
      const deadlineMs = task.deadline_ist
        ? Date.parse(`${task.deadline_ist}T18:00:00+05:30`)
        : NaN;
      const isOverdue =
        task.state !== "Confirmed" &&
        !Number.isNaN(deadlineMs) &&
        !Number.isNaN(nowMs) &&
        deadlineMs < nowMs;
      const isImpacted = impactedSet.has(task.id);

      let borderColor = "#3f3f46";
      let bgColor = "#111114";
      let badgeColor = "#a1a1aa";

      if (task.state === "Confirmed") {
        borderColor = "#10b981";
        bgColor = "#064e3b33";
        badgeColor = "#34d399";
      } else if (task.state === "DeclaredDone") {
        borderColor = "#f59e0b";
        bgColor = "#78350f33";
        badgeColor = "#fbbf24";
      } else if (task.state === "Blocked" || isOverdue) {
        borderColor = "#ef4444";
        bgColor = "#7f1d1d33";
        badgeColor = "#f87171";
      } else if (task.state === "Countered") {
        borderColor = "#f97316";
        bgColor = "#7c2d1233";
        badgeColor = "#fb923c";
      } else if (task.state === "Promised") {
        borderColor = "#3b82f6";
        bgColor = "#1e3a8a33";
        badgeColor = "#60a5fa";
      }

      if (isImpacted && task.state !== "Confirmed") {
        borderColor = "#ef4444";
      }

      const pos = positions[task.id] ?? { x: 40, y: 40 };

      return {
        id: task.id,
        position: pos,
        draggable: false,
        data: {
          label: (
            <div className="w-56 text-left">
              <div className="mb-1 flex items-center justify-between gap-1">
                <span className="font-mono text-[11px] font-bold text-zinc-100">
                  {task.id} · {task.owner ?? "Unassigned"}
                </span>
                <span
                  style={{ color: badgeColor }}
                  className="font-mono text-[10px] font-semibold"
                >
                  {task.state}
                </span>
              </div>
              <div className="line-clamp-2 text-xs font-medium text-zinc-200">
                {task.text}
              </div>
              {(isOverdue || isImpacted) && (
                <div className="mt-1 flex flex-wrap gap-1 font-mono text-[9px]">
                  {isOverdue && (
                    <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-rose-300">
                      Overdue
                    </span>
                  )}
                  {isImpacted && (
                    <span className="rounded bg-red-500/20 px-1.5 py-0.5 text-red-300">
                      Impacted
                    </span>
                  )}
                </div>
              )}
              <div className="mt-1.5 flex items-center justify-between gap-2 font-mono text-[10px] text-zinc-400">
                <span className="whitespace-nowrap">
                  Due:{" "}
                  {task.state === "Countered" && task.proposed_deadline_ist
                    ? `${task.proposed_deadline_ist} (+24h)`
                    : task.deadline_ist ?? "TBD"}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onInspectWhy(task);
                  }}
                  className="nodrag nopan inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded bg-sky-500/15 px-1.5 py-0.5 text-sky-300 hover:bg-sky-500/30"
                >
                  <Eye className="h-2.5 w-2.5" />
                  Why →
                </button>
              </div>
            </div>
          ),
        },
        style: {
          background: bgColor,
          border: `2px solid ${borderColor}`,
          borderRadius: "10px",
          padding: "10px 12px",
          color: "#f4f4f5",
          boxShadow: isImpacted
            ? "0 0 0 2px rgba(239, 68, 68, 0.3)"
            : "none",
        },
      };
    });

    const rfEdges: Edge[] = [];
    for (const task of tasks) {
      for (const edgeMeta of task.dependency_edges) {
        const parent = byId.get(edgeMeta.parent_id);
        if (!parent) continue;

        const parentDeadlineMs = parent.deadline_ist
          ? Date.parse(`${parent.deadline_ist}T18:00:00+05:30`)
          : NaN;
        const parentOverdue =
          parent.state !== "Confirmed" &&
          !Number.isNaN(parentDeadlineMs) &&
          !Number.isNaN(nowMs) &&
          parentDeadlineMs < nowMs;

        const isHot =
          parent.state !== "Confirmed" &&
          (parent.state === "Blocked" ||
            parent.state === "Countered" ||
            parent.slip_days > 0 ||
            parentOverdue ||
            impactedSet.has(task.id));

        const stroke = isHot
          ? "#ef4444"
          : edgeMeta.confirmed
            ? "#52525b"
            : "#a1a1aa";

        rfEdges.push({
          id: `${edgeMeta.parent_id}->${task.id}`,
          source: edgeMeta.parent_id,
          target: task.id,
          animated: isHot,
          label: edgeMeta.confirmed ? undefined : "Inferred",
          labelStyle: { fill: "#a1a1aa", fontSize: 10 },
          labelBgStyle: { fill: "#111114" },
          style: {
            stroke,
            strokeWidth: isHot ? 2.2 : 1.5,
            strokeDasharray: edgeMeta.confirmed ? undefined : "6 4",
          },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: stroke,
          },
        });
      }
    }

    return { nodes: rfNodes, edges: rfEdges };
  }, [tasks, impactedSet, nowMs, onInspectWhy]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center rounded-xl border border-white/10 bg-[#0B0D14]/90 p-1 font-mono text-xs">
          <button
            type="button"
            onClick={() => setGraphMode("3d")}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1 transition ${
              graphMode === "3d"
                ? "bg-sky-500 text-slate-950 font-semibold shadow-sm shadow-sky-500/30"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Box className="h-3.5 w-3.5" />
            3D Spatial Orbit
          </button>
          <button
            type="button"
            onClick={() => setGraphMode("2d")}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1 transition ${
              graphMode === "2d"
                ? "bg-sky-500 text-slate-950 font-semibold shadow-sm shadow-sky-500/30"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Network className="h-3.5 w-3.5" />
            2D DAG
          </button>
        </div>

        <span className="font-mono text-[11px] text-zinc-400">
          {tasks.length} nodes · {criticalPathImpact.criticalPathIds.length} on critical path
        </span>
      </div>

      {unconfirmedEdges.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          <span>
            {unconfirmedEdges.length} inferred (dashed) dependency edge awaiting
            confirmation:
          </span>
          <div className="flex flex-wrap gap-2">
            {unconfirmedEdges.map((edge) => (
              <button
                key={`${edge.parentId}->${edge.childId}`}
                type="button"
                onClick={() =>
                  onTaskAction(edge.childId, {
                    action: "confirm_edge",
                    parentId: edge.parentId,
                  })
                }
                className="flex items-center gap-1 rounded border border-amber-400/50 bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-500/30"
              >
                <CheckCircle2 className="h-3 w-3" />
                Confirm Edge ({edge.parentId} → {edge.childId})
              </button>
            ))}
          </div>
        </div>
      )}

      {graphMode === "3d" ? (
        <BlastRadius3D
          tasks={tasks}
          criticalPathImpact={criticalPathImpact}
          simulatedNowIso={simulatedNowIso}
          onInspectWhy={onInspectWhy}
        />
      ) : (
        <div className="relative h-[580px] w-full overflow-hidden rounded-2xl border border-[#27272A] bg-[#07080D]">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            fitView
            nodesConnectable={false}
            onNodeClick={(_evt, node) => {
              const found = tasks.find((t) => t.id === node.id);
              if (found) onInspectWhy(found);
            }}
          >
            <Background color="#27272A" gap={20} />
            <Controls className="!bg-[#111114] !border-[#27272A] !text-zinc-200" />
          </ReactFlow>

          <div className="pointer-events-none absolute bottom-3 left-14 right-3 z-10 flex flex-wrap items-center gap-3 rounded-lg border border-white/10 bg-[#0B0D14]/85 px-3 py-1 font-mono text-[10px] text-zinc-300 backdrop-blur">
            <span>Promised</span>
            <span className="text-orange-300">Countered</span>
            <span className="text-red-400">Blocked</span>
            <span className="text-rose-400">Overdue</span>
            <span className="text-amber-300">Declared done</span>
            <span className="text-emerald-400">Confirmed</span>
            <span className="text-red-300">Impacted</span>
          </div>
        </div>
      )}
    </div>
  );
}
