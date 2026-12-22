"use client";

import React, { useState } from "react";
import { AlertCircle, CheckCircle2, HelpCircle, XCircle } from "lucide-react";
import type {
  ClarificationItem,
  ClarificationResolutionPayload,
} from "@/types/vachan";

interface ClarificationQueueProps {
  clarifications: ClarificationItem[];
  onResolve: (
    id: string,
    payload: ClarificationResolutionPayload
  ) => Promise<void>;
}

export function ClarificationQueue({
  clarifications,
  onResolve,
}: ClarificationQueueProps) {
  const openItems = clarifications.filter((c) => !c.resolved);
  const [selectedOwners, setSelectedOwners] = useState<Record<string, string>>(
    {}
  );
  const [selectedDates, setSelectedDates] = useState<Record<string, string>>(
    {}
  );
  const [busyId, setBusyId] = useState<string | null>(null);

  if (openItems.length === 0) {
    return (
      <section className="glass-panel rounded-2xl p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-zinc-100">
              Clarification Queue
            </h2>
          </div>
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
            All clear (0 open)
          </span>
        </div>
      </section>
    );
  }

  const handleResolve = async (
    id: string,
    payload: ClarificationResolutionPayload
  ) => {
    setBusyId(id);
    try {
      await onResolve(id, payload);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="glass-panel rounded-2xl border-amber-500/40 p-4 shadow-[0_0_28px_-10px_rgba(245,158,11,0.35)]">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <AlertCircle className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-semibold text-zinc-100">
            Clarification Queue
          </h2>
          <span className="rounded-full bg-amber-500/20 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-300">
            {openItems.length} needs input
          </span>
        </div>
        <span className="text-[11px] text-zinc-400">
          Guardrails hold ambiguous promises here — zero silent guessing.
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {openItems.map((item) => {
          const pickedOwner =
            selectedOwners[item.id] ??
            (item.raw_item?.owner_raw &&
            !["koi", "hum", "hum log"].includes(
              item.raw_item.owner_raw.toLowerCase()
            ) &&
            !item.raw_item.owner_raw.includes("and")
              ? item.raw_item.owner_raw
              : "");
          const pickedDate = selectedDates[item.id] ?? "";
          const isBusy = busyId === item.id;

          return (
            <div
              key={item.id}
              className="flex flex-col justify-between gap-3 rounded-lg border border-[#27272A] bg-[#09090B] p-3.5"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
                      {item.id}
                    </span>
                    <span className="rounded border border-[#27272A] bg-[#111114] px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                      {item.reason}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleResolve(item.id, { discard: true })}
                    className="flex items-center gap-1 text-[11px] text-zinc-500 hover:text-red-400"
                    title="Discard item"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Discard
                  </button>
                </div>

                <p className="text-xs font-medium text-zinc-100">
                  {item.message}
                </p>
                <p className="rounded border-l-2 border-zinc-700 pl-2 text-[11px] italic text-zinc-400">
                  &ldquo;{item.quote}&rdquo;
                </p>
              </div>

              {/* Controls based on clarification kind */}
              <div className="space-y-2 border-t border-[#27272A] pt-2.5">
                {item.kind === "decision_reversal" && item.decision_id && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        handleResolve(item.id, { decisionAction: "reopen" })
                      }
                      className="rounded-md border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-xs font-medium text-amber-200 hover:bg-amber-500/25"
                    >
                      Reopen {item.decision_id}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        handleResolve(item.id, { decisionAction: "keep" })
                      }
                      className="rounded-md border border-[#27272A] bg-[#111114] px-3 py-1 text-xs font-medium text-zinc-200 hover:border-zinc-600"
                    >
                      Keep {item.decision_id}
                    </button>
                  </div>
                )}

                {item.kind === "impossible_plan" && item.suggested_fix_date_ist && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        handleResolve(item.id, {
                          dateIst: item.suggested_fix_date_ist!,
                        })
                      }
                      className="rounded-md border border-blue-500/40 bg-blue-500/15 px-3 py-1 text-xs font-medium text-blue-200 hover:bg-blue-500/25"
                    >
                      1-Tap Fix: Set to {item.suggested_fix_date_ist}
                    </button>
                  </div>
                )}

                {item.kind === "cycle" && item.task_id && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      handleResolve(item.id, {
                        removeDependencyParentId: item.task_id!,
                      })
                    }
                    className="rounded-md border border-red-500/40 bg-red-500/15 px-3 py-1 text-xs font-medium text-red-200"
                  >
                    Break Cycle
                  </button>
                )}

                {(item.kind === "owner" ||
                  item.kind === "date" ||
                  item.kind === "not_mine" ||
                  item.kind === "low_confidence") && (
                  <div className="space-y-2">
                    {item.suggested_owners && item.suggested_owners.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] uppercase tracking-wider text-zinc-500">
                          Owner:
                        </span>
                        {item.suggested_owners.map((owner) => (
                          <button
                            key={owner}
                            type="button"
                            onClick={() => {
                              if (item.kind === "not_mine" && item.task_id) {
                                handleResolve(item.id, { owner });
                              } else {
                                setSelectedOwners((prev) => ({
                                  ...prev,
                                  [item.id]: owner,
                                }));
                              }
                            }}
                            className={`rounded-md border px-2 py-0.5 text-xs transition ${
                              pickedOwner === owner
                                ? "border-blue-500 bg-blue-500/20 text-blue-200"
                                : "border-[#27272A] bg-[#111114] text-zinc-300 hover:border-zinc-600"
                            }`}
                          >
                            {owner}
                          </button>
                        ))}
                      </div>
                    )}

                    {item.kind !== "not_mine" && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] uppercase tracking-wider text-zinc-500">
                          Deadline:
                        </span>
                        {item.suggested_dates?.map((sd) => (
                          <button
                            key={sd.dateIst}
                            type="button"
                            onClick={() =>
                              setSelectedDates((prev) => ({
                                ...prev,
                                [item.id]: sd.dateIst,
                              }))
                            }
                            className={`rounded-md border px-2 py-0.5 text-xs transition ${
                              pickedDate === sd.dateIst
                                ? "border-emerald-500 bg-emerald-500/20 text-emerald-200"
                                : "border-[#27272A] bg-[#111114] text-zinc-300 hover:border-zinc-600"
                            }`}
                          >
                            {sd.label}
                          </button>
                        ))}
                        <input
                          type="date"
                          value={pickedDate}
                          onChange={(e) =>
                            setSelectedDates((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          className="rounded border border-[#27272A] bg-[#111114] px-2 py-0.5 font-mono text-[11px] text-zinc-200 outline-none focus:border-blue-500"
                        />
                      </div>
                    )}

                    {item.kind !== "not_mine" && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={
                            isBusy ||
                            (!pickedOwner && !item.raw_item?.owner_raw) ||
                            !pickedDate
                          }
                          onClick={() =>
                            handleResolve(item.id, {
                              owner: pickedOwner || undefined,
                              dateIst: pickedDate || undefined,
                              acceptLowConfidence:
                                item.kind === "low_confidence",
                            })
                          }
                          className="flex items-center gap-1 rounded-md bg-amber-500 px-3 py-1 text-xs font-semibold text-zinc-950 transition hover:bg-amber-400 disabled:opacity-40"
                        >
                          <HelpCircle className="h-3.5 w-3.5" />
                          Resolve &amp; Promote
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {item.kind === "counter_sooner" && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleResolve(item.id, { discard: true })}
                    className="rounded-md border border-[#27272A] bg-[#111114] px-3 py-1 text-xs text-zinc-200 hover:border-zinc-600"
                  >
                    Acknowledge Host Review
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
