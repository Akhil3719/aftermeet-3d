"use client";

import React, { useState } from "react";
import {
  Box,
  Check,
  Clock,
  Eye,
  LayoutList,
  Lock,
  PauseCircle,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { getLanguageSpec } from "@/lib/languages";
import type {
  Decision,
  ParkedIdea,
  Task,
  TaskActionPayload,
  TaskState,
} from "@/types/vachan";

interface TaskBoardProps {
  tasks: Task[];
  decisions: Decision[];
  parkedIdeas: ParkedIdea[];
  onTaskAction: (taskId: string, payload: TaskActionPayload) => Promise<void>;
  onInspectWhy: (task: Task) => void;
}

const STATE_BADGE: Record<TaskState, string> = {
  PendingAccept: "border-zinc-600 bg-zinc-800/80 text-zinc-200",
  Promised: "border-sky-500/40 bg-sky-500/15 text-sky-300",
  Countered: "border-orange-500/40 bg-orange-500/15 text-orange-300",
  Blocked: "border-red-500/40 bg-red-500/15 text-red-300",
  DeclaredDone: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  Confirmed: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
};

export function TaskBoard({
  tasks,
  decisions,
  parkedIdeas,
  onTaskAction,
  onInspectWhy,
}: TaskBoardProps) {
  const [boardLayout, setBoardLayout] = useState<"3d" | "list">("3d");
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);

  const runTaskAction = async (taskId: string, payload: TaskActionPayload) => {
    setBusyTaskId(taskId);
    try {
      await onTaskAction(taskId, payload);
    } finally {
      setBusyTaskId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Commitment Board */}
      <section className="glass-panel rounded-2xl p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2
                className="text-base font-bold text-zinc-100"
                style={{ fontFamily: "var(--font-space-grotesk)" }}
              >
                3D Spatial Commitment Matrix
              </h2>
              <span className="rounded border border-sky-400/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[10px] text-sky-300">
                {tasks.filter((t) => t.state === "Confirmed").length}/
                {tasks.length} confirmed
              </span>
            </div>
            <p className="text-[11px] text-zinc-400">
              PendingAccept → Promised / Countered / Blocked → DeclaredDone
              (waiting peer confirms) → Confirmed
            </p>
          </div>

          <div className="inline-flex items-center rounded-xl border border-white/10 bg-[#07080D] p-1 font-mono text-[11px]">
            <button
              type="button"
              onClick={() => setBoardLayout("3d")}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 transition ${
                boardLayout === "3d"
                  ? "bg-sky-400 text-slate-950 font-semibold"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Box className="h-3.5 w-3.5" />
              3D Spatial
            </button>
            <button
              type="button"
              onClick={() => setBoardLayout("list")}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 transition ${
                boardLayout === "list"
                  ? "bg-sky-400 text-slate-950 font-semibold"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <LayoutList className="h-3.5 w-3.5" />
              Compact List
            </button>
          </div>
        </div>

        {tasks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/15 p-8 text-center text-xs text-zinc-400">
            No commitments yet. Choose <strong>M1</strong> or a regional preset
            above and click <strong>Extract &amp; Update 3D Ledger</strong>.
          </div>
        ) : boardLayout === "list" ? (
          <div className="space-y-2">
            {tasks.map((task) => {
              const langSpec = getLanguageSpec(task.language);
              const isBusy = busyTaskId === task.id;
              return (
                <div
                  key={task.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#07080D]/85 px-3.5 py-2.5"
                >
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-zinc-200">
                      {task.id}
                    </span>
                    <span
                      className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${STATE_BADGE[task.state]}`}
                    >
                      {task.state}
                    </span>
                    {task.language && (
                      <span
                        className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${langSpec.colorClass}`}
                      >
                        {langSpec.shortCode}
                      </span>
                    )}
                    <span className="truncate text-xs font-medium text-zinc-100">
                      {task.text}
                    </span>
                    <span className="font-mono text-[11px] text-zinc-400">
                      · {task.owner ?? "TBD"} · {task.deadline_ist ?? "TBD"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {task.state === "PendingAccept" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          runTaskAction(task.id, {
                            action: "accept",
                            actor: task.owner ?? "Host",
                          })
                        }
                        className="rounded border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 text-[11px] text-sky-200 disabled:opacity-50"
                      >
                        Accept
                      </button>
                    )}
                    {(task.state === "Promised" ||
                      task.state === "Blocked") && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          runTaskAction(task.id, {
                            action: "declare_done",
                            actor: task.owner ?? "Host",
                          })
                        }
                        className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-200 disabled:opacity-50"
                      >
                        Done
                      </button>
                    )}
                    {task.state === "DeclaredDone" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          runTaskAction(task.id, {
                            action: "confirm_on_behalf",
                          })
                        }
                        className="rounded bg-amber-500 px-2 py-0.5 text-[10px] font-semibold text-slate-950 disabled:opacity-50"
                      >
                        Confirm ({task.waiting_on.join(", ") || "Peer"})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onInspectWhy(task)}
                      className="flex items-center gap-1 rounded border border-white/10 bg-[#11131F] px-2 py-0.5 text-[11px] text-zinc-300 hover:border-sky-400/50"
                    >
                      <Eye className="h-3 w-3" />
                      Why
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="spatial-board-stage">
            <div className="spatial-board-tilt grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
              {tasks.map((task) => {
                const langSpec = getLanguageSpec(task.language);
                const isBusy = busyTaskId === task.id;
                const isSatisfactionHighlight = task.state === "DeclaredDone";

                return (
                  <div
                    key={task.id}
                    className={`card-3d-lift flex flex-col justify-between gap-3 rounded-xl border p-3.5 backdrop-blur-md ${
                      task.state === "Confirmed"
                        ? "border-emerald-500/35 bg-[#080F0E]/85"
                        : task.state === "Blocked"
                          ? "border-red-500/45 bg-[#120A0D]/90"
                          : isSatisfactionHighlight
                            ? "border-amber-400/55 bg-[#141009]/90 shadow-[0_0_24px_-8px_rgba(245,158,11,0.4)]"
                            : "border-white/10 bg-[#0A0C16]/85"
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-zinc-100">
                            {task.id}
                          </span>
                          <span
                            className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${STATE_BADGE[task.state]}`}
                          >
                            {task.state}
                          </span>
                          {task.language && (
                            <span
                              className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${langSpec.colorClass}`}
                              title={`Detected language: ${langSpec.label}`}
                            >
                              {langSpec.shortCode}
                            </span>
                          )}
                          {task.slip_days > 0 && (
                            <span className="rounded border border-red-500/40 bg-red-500/15 px-1.5 py-0.5 font-mono text-[10px] text-red-300">
                              +{task.slip_days}d drift
                            </span>
                          )}
                          {task.meetings_unchanged >= 2 &&
                            task.state !== "Confirmed" && (
                              <span className="rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                                Zombie ({task.meetings_unchanged}m)
                              </span>
                            )}
                        </div>

                        <button
                          type="button"
                          onClick={() => onInspectWhy(task)}
                          className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#11131F] px-2 py-0.5 text-[11px] text-zinc-300 hover:border-sky-400/50 hover:text-white"
                        >
                          <Eye className="h-3 w-3" />
                          Why
                        </button>
                      </div>

                      <p className="text-sm font-semibold leading-snug text-zinc-100">
                        {task.text}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-400">
                        <span>
                          Owner:{" "}
                          <strong className="text-zinc-200">
                            {task.owner ?? "Unassigned"}
                          </strong>
                        </span>
                        {task.requester && (
                          <span>
                            Requester:{" "}
                            <strong className="text-zinc-200">
                              {task.requester}
                            </strong>
                          </span>
                        )}
                        <span className="font-mono text-sky-300/90">
                          Due: {task.deadline_ist ?? "TBD"}
                        </span>
                      </div>

                      {task.depends_on.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1 text-[11px] text-zinc-500">
                          <span>Depends on:</span>
                          {task.depends_on.map((depId) => (
                            <span
                              key={depId}
                              className="rounded border border-white/10 bg-[#11131F] px-1.5 py-0.5 font-mono text-[10px] text-zinc-300"
                            >
                              {depId}
                            </span>
                          ))}
                        </div>
                      )}

                      {task.state === "Countered" &&
                        task.proposed_deadline_ist && (
                          <div className="rounded-lg border border-amber-500/35 bg-orange-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
                            Proposed +24h →{" "}
                            <span className="font-mono font-semibold">
                              {task.proposed_deadline_ist}
                            </span>{" "}
                            (waiting on{" "}
                            <strong>
                              {task.counter_waiting_on ?? "Host"}
                            </strong>
                            )
                          </div>
                        )}

                      {isSatisfactionHighlight && (
                        <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-2 text-[11px] text-amber-100">
                          <div>
                            <div className="font-mono text-[9px] uppercase tracking-wider text-amber-300">
                              Satisfaction Loop Active
                            </div>
                            <span>
                              Waiting on{" "}
                              <strong>
                                {task.waiting_on.join(", ") || "Confirmer"}
                              </strong>{" "}
                              to confirm unblocked
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              runTaskAction(task.id, {
                                action: "confirm_on_behalf",
                              })
                            }
                            className="shrink-0 rounded-lg bg-amber-400 px-2.5 py-1 text-[10px] font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
                          >
                            Confirm on behalf
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Quick Host/Board Actions (Scoped loading per card) */}
                    {task.state !== "Confirmed" && (
                      <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-2.5">
                        {task.state === "PendingAccept" && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                runTaskAction(task.id, {
                                  action: "accept",
                                  actor: task.owner ?? "Host",
                                })
                              }
                              className="rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-0.5 text-[11px] text-sky-200 hover:bg-sky-500/25 disabled:opacity-50"
                            >
                              {isBusy ? "..." : "Accept"}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                runTaskAction(task.id, {
                                  action: "counter_24h",
                                  actor: task.owner ?? "Host",
                                })
                              }
                              className="rounded-lg border border-amber-500/40 bg-orange-500/15 px-2.5 py-0.5 text-[11px] text-amber-200 hover:bg-orange-500/25 disabled:opacity-50"
                            >
                              +24h
                            </button>
                          </>
                        )}

                        {(task.state === "Promised" ||
                          task.state === "Blocked") && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                runTaskAction(task.id, {
                                  action: "declare_done",
                                  actor: task.owner ?? "Host",
                                })
                              }
                              className="flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
                            >
                              <Check className="h-3 w-3" />
                              Done
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                runTaskAction(task.id, {
                                  action: "counter_24h",
                                  actor: task.owner ?? "Host",
                                })
                              }
                              className="flex items-center gap-1 rounded-lg border border-amber-500/40 bg-orange-500/15 px-2.5 py-0.5 text-[11px] text-amber-200 hover:bg-orange-500/25 disabled:opacity-50"
                            >
                              <Clock className="h-3 w-3" />
                              +24h
                            </button>
                          </>
                        )}

                        {task.state === "Promised" && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              runTaskAction(task.id, {
                                action: "block",
                                actor: task.owner ?? "Host",
                              })
                            }
                            className="flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/15 px-2.5 py-0.5 text-[11px] text-red-200 hover:bg-red-500/25 disabled:opacity-50"
                          >
                            <PauseCircle className="h-3 w-3" />
                            Blocked
                          </button>
                        )}

                        {task.state === "Blocked" && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              runTaskAction(task.id, {
                                action: "unblock",
                                actor: task.owner ?? "Host",
                              })
                            }
                            className="rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-0.5 text-[11px] text-sky-200 hover:bg-sky-500/25 disabled:opacity-50"
                          >
                            Unblock
                          </button>
                        )}

                        {task.state === "Countered" && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              runTaskAction(task.id, {
                                action: "counter_ok",
                                actor: task.counter_waiting_on ?? "Host",
                              })
                            }
                            className="rounded-lg border border-amber-500/40 bg-orange-500/15 px-2.5 py-0.5 text-[11px] text-amber-200 hover:bg-orange-500/25 disabled:opacity-50"
                          >
                            OK (+24h)
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Bottom Decision Ledger & Parked Ideas */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="glass-panel rounded-2xl p-4">
          <div className="mb-3 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-sky-400" />
            <h3 className="text-sm font-semibold text-zinc-100">
              Decision Ledger
            </h3>
          </div>
          {decisions.length === 0 ? (
            <p className="text-xs text-zinc-500">No decisions locked yet.</p>
          ) : (
            <ul className="space-y-2">
              {decisions.map((d) => (
                <li
                  key={d.id}
                  className="flex items-start justify-between gap-2 rounded-xl border border-white/10 bg-[#07080D]/80 p-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-zinc-300">
                        {d.id}
                      </span>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                          d.status === "Active"
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                            : "border-amber-500/30 bg-amber-500/10 text-amber-300"
                        }`}
                      >
                        {d.status}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-100">{d.text}</p>
                  </div>
                  <Lock className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="glass-panel rounded-2xl p-4">
          <div className="mb-3 flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-400" />
            <h3 className="text-sm font-semibold text-zinc-100">
              Parked Ideas
            </h3>
          </div>
          {parkedIdeas.length === 0 ? (
            <p className="text-xs text-zinc-500">No parked ideas yet.</p>
          ) : (
            <ul className="space-y-2">
              {parkedIdeas.map((p) => (
                <li
                  key={p.id}
                  className="rounded-xl border border-white/10 bg-[#07080D]/80 p-3"
                >
                  <div className="mb-1 flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-zinc-400">
                      {p.id}
                    </span>
                    {p.speaker && (
                      <span className="text-[11px] text-zinc-500">
                        by {p.speaker}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-200">{p.text}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
