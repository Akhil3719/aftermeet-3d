"use client";

import React, { useState } from "react";
import {
  Check,
  Clock,
  PauseCircle,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  X,
} from "lucide-react";
import type {
  ReopenReasonCode,
  Task,
  TaskActionPayload,
} from "@/types/vachan";

interface PhoneSimulatorDrawerProps {
  open: boolean;
  onClose: () => void;
  tasks: Task[];
  onTaskAction: (taskId: string, payload: TaskActionPayload) => Promise<void>;
}

const PERSONAS = ["Priya", "Rohan", "Meera", "Aarav"] as const;

const REOPEN_REASONS: { code: ReopenReasonCode; label: string }[] = [
  { code: "creds", label: "Missing token/info" },
  { code: "bug", label: "Still broken" },
  { code: "scope", label: "Incomplete" },
];

export function PhoneSimulatorDrawer({
  open,
  onClose,
  tasks,
  onTaskAction,
}: PhoneSimulatorDrawerProps) {
  const [persona, setPersona] = useState<(typeof PERSONAS)[number]>("Priya");
  const [reopenPickerId, setReopenPickerId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!open) return null;

  const runAction = async (taskId: string, payload: TaskActionPayload) => {
    setBusyId(taskId);
    try {
      await onTaskAction(taskId, payload);
      setReopenPickerId(null);
    } finally {
      setBusyId(null);
    }
  };

  // Persona buckets
  const pendingAccepts = tasks.filter(
    (t) => t.owner === persona && t.state === "PendingAccept"
  );
  const counterOffers = tasks.filter(
    (t) => t.state === "Countered" && t.counter_waiting_on === persona
  );
  const unblockChecks = tasks.filter(
    (t) => t.state === "DeclaredDone" && t.waiting_on.includes(persona)
  );
  const activeWork = tasks.filter(
    (t) =>
      t.owner === persona &&
      (t.state === "Promised" || t.state === "Blocked")
  );
  const confirmedMine = tasks.filter(
    (t) => t.owner === persona && t.state === "Confirmed"
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-md flex-col border-l border-[#27272A] bg-[#09090B] shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-[#27272A] px-4 py-3">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-blue-400" />
            <h2 className="text-sm font-semibold text-zinc-100">
              Phone Simulator (Local Session)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Persona Tabs */}
        <div className="grid grid-cols-4 gap-1 border-b border-[#27272A] bg-[#111114] p-2">
          {PERSONAS.map((p) => {
            const count = tasks.filter(
              (t) =>
                (t.owner === p && t.state === "PendingAccept") ||
                (t.state === "Countered" && t.counter_waiting_on === p) ||
                (t.state === "DeclaredDone" && t.waiting_on.includes(p))
            ).length;

            return (
              <button
                key={p}
                type="button"
                onClick={() => {
                  setPersona(p);
                  setReopenPickerId(null);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition ${
                  persona === p
                    ? "bg-blue-600 text-white"
                    : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                }`}
              >
                <span>{p}</span>
                {count > 0 && (
                  <span
                    className={`rounded-full px-1.5 text-[10px] font-bold ${
                      persona === p
                        ? "bg-white/20 text-white"
                        : "bg-amber-500/20 text-amber-300"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Mobile Frame Body (3D Bezel) */}
        <div className="flex-1 overflow-y-auto p-4" style={{ perspective: "1000px" }}>
          <div className="mx-auto space-y-4 rounded-3xl border border-sky-400/25 bg-[#0D101B] p-4 shadow-[0_24px_50px_-15px_rgba(56,189,248,0.28)]">
            <div className="mx-auto mb-1 h-1.5 w-16 rounded-full bg-zinc-700/70" />
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <span className="text-xs font-semibold text-zinc-200">
                AfterMeet Bot · {persona}&apos;s Phone
              </span>
              <span className="font-mono text-[10px] text-emerald-400">
                ● IST Live
              </span>
            </div>

            {/* 1. Unblock Checks (DeclaredDone waiting on persona) */}
            {unblockChecks.map((task) => (
              <div
                key={`unblock-${task.id}`}
                className="space-y-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase text-amber-300">
                    Unblock Check · {task.id}
                  </span>
                  <span className="text-[10px] text-zinc-400">
                    from {task.owner}
                  </span>
                </div>
                <p className="text-xs text-zinc-100">
                  <strong>{task.owner}</strong> marked &ldquo;{task.text}&rdquo;
                  done. Are you unblocked?
                </p>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyId === task.id}
                    onClick={() =>
                      runAction(task.id, {
                        action: "confirm_unblocked",
                        actor: persona,
                      })
                    }
                    className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Unblocked
                  </button>
                  <button
                    type="button"
                    disabled={busyId === task.id}
                    onClick={() =>
                      setReopenPickerId(
                        reopenPickerId === task.id ? null : task.id
                      )
                    }
                    className="flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-1.5 text-xs font-medium text-red-200 hover:bg-red-500/25"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Not yet
                  </button>
                </div>

                {reopenPickerId === task.id && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {REOPEN_REASONS.map((r) => (
                      <button
                        key={r.code}
                        type="button"
                        disabled={busyId === task.id}
                        onClick={() =>
                          runAction(task.id, {
                            action: "reopen",
                            actor: persona,
                            reason: r.code,
                          })
                        }
                        className="rounded border border-red-500/40 bg-[#09090B] px-2 py-1 text-[11px] text-red-200 hover:bg-red-500/20"
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {/* 2. Counter-Offers waiting on persona */}
            {counterOffers.map((task) => (
              <div
                key={`counter-${task.id}`}
                className="space-y-2 rounded-xl border border-amber-500/40 bg-orange-500/10 p-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase text-amber-300">
                    Counter-Offer · {task.id}
                  </span>
                  <span className="font-mono text-[10px] text-amber-200">
                    → {task.proposed_deadline_ist}
                  </span>
                </div>
                <p className="text-xs text-zinc-100">
                  <strong>{task.owner}</strong> asked for +24h on &ldquo;
                  {task.text}&rdquo; (until {task.proposed_deadline_ist}).
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busyId === task.id}
                    onClick={() =>
                      runAction(task.id, {
                        action: "counter_ok",
                        actor: persona,
                      })
                    }
                    className="rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-orange-400"
                  >
                    OK (+24h)
                  </button>
                  <button
                    type="button"
                    disabled={busyId === task.id}
                    onClick={() =>
                      runAction(task.id, {
                        action: "counter_sooner",
                        actor: persona,
                      })
                    }
                    className="rounded-lg border border-[#27272A] bg-[#09090B] px-3 py-1.5 text-xs text-zinc-200 hover:border-zinc-500"
                  >
                    Need it sooner
                  </button>
                </div>
              </div>
            ))}

            {/* 3. Promise Receipts (PendingAccept) */}
            {pendingAccepts.map((task) => (
              <div
                key={`receipt-${task.id}`}
                className="space-y-2 rounded-xl border border-blue-500/40 bg-blue-500/10 p-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase text-blue-300">
                    Promise Receipt · {task.id}
                  </span>
                  <span className="font-mono text-[10px] text-zinc-300">
                    Due {task.deadline_ist}
                  </span>
                </div>
                <p className="text-xs font-medium text-zinc-100">{task.text}</p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={busyId === task.id}
                    onClick={() =>
                      runAction(task.id, { action: "accept", actor: persona })
                    }
                    className="flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-500"
                  >
                    <Check className="h-3 w-3" />
                    Accept
                  </button>
                  <button
                    type="button"
                    disabled={busyId === task.id}
                    onClick={() =>
                      runAction(task.id, {
                        action: "counter_24h",
                        actor: persona,
                      })
                    }
                    className="flex items-center gap-1 rounded-lg border border-amber-500/40 bg-orange-500/15 px-2.5 py-1 text-xs text-amber-200"
                  >
                    <Clock className="h-3 w-3" />
                    +24h
                  </button>
                  <button
                    type="button"
                    disabled={busyId === task.id}
                    onClick={() =>
                      runAction(task.id, { action: "block", actor: persona })
                    }
                    className="flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/15 px-2.5 py-1 text-xs text-red-200"
                  >
                    <PauseCircle className="h-3 w-3" />
                    Blocked
                  </button>
                  <button
                    type="button"
                    disabled={busyId === task.id}
                    onClick={() =>
                      runAction(task.id, { action: "not_mine", actor: persona })
                    }
                    className="rounded-lg border border-[#27272A] bg-[#09090B] px-2.5 py-1 text-xs text-zinc-300"
                  >
                    Not mine
                  </button>
                </div>
              </div>
            ))}

            {/* 4. Active Tasks (Promised / Blocked) */}
            {activeWork.map((task) => (
              <div
                key={`active-${task.id}`}
                className="space-y-2 rounded-xl border border-[#27272A] bg-[#09090B] p-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-semibold text-zinc-400">
                    {task.id} · {task.state}
                  </span>
                  <span className="font-mono text-[10px] text-zinc-400">
                    Due {task.deadline_ist}
                  </span>
                </div>
                <p className="text-xs font-medium text-zinc-100">{task.text}</p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={busyId === task.id}
                    onClick={() =>
                      runAction(task.id, {
                        action: "declare_done",
                        actor: persona,
                      })
                    }
                    className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    <Check className="h-3 w-3" />
                    Done
                  </button>
                  <button
                    type="button"
                    disabled={busyId === task.id}
                    onClick={() =>
                      runAction(task.id, {
                        action: "counter_24h",
                        actor: persona,
                      })
                    }
                    className="rounded-lg border border-amber-500/40 bg-orange-500/15 px-2.5 py-1 text-xs text-amber-200"
                  >
                    +24h
                  </button>
                  {task.state === "Blocked" ? (
                    <button
                      type="button"
                      disabled={busyId === task.id}
                      onClick={() =>
                        runAction(task.id, { action: "unblock", actor: persona })
                      }
                      className="rounded-lg border border-blue-500/40 bg-blue-500/15 px-2.5 py-1 text-xs text-blue-200"
                    >
                      Unblock / Resume
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === task.id}
                      onClick={() =>
                        runAction(task.id, { action: "block", actor: persona })
                      }
                      className="rounded-lg border border-red-500/40 bg-red-500/15 px-2.5 py-1 text-xs text-red-200"
                    >
                      Blocked
                    </button>
                  )}
                </div>
              </div>
            ))}

            {pendingAccepts.length === 0 &&
              counterOffers.length === 0 &&
              unblockChecks.length === 0 &&
              activeWork.length === 0 && (
                <div className="py-6 text-center text-xs text-zinc-500">
                  No pending receipts or unblock checks for {persona}.
                  {confirmedMine.length > 0 && (
                    <div className="mt-2 text-emerald-400">
                      {confirmedMine.length} promise(s) confirmed green!
                    </div>
                  )}
                </div>
              )}
          </div>
        </div>
      </div>
    </div>
  );
}
