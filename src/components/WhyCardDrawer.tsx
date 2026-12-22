"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronRight, FileCode2, X } from "lucide-react";
import type { Task } from "@/types/vachan";

interface WhyCardDrawerProps {
  task: Task | null;
  onClose: () => void;
}

export function WhyCardDrawer({ task, onClose }: WhyCardDrawerProps) {
  const [showRawJson, setShowRawJson] = useState(false);

  if (!task) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-lg flex-col border-l border-[#27272A] bg-[#09090B] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#27272A] px-4 py-3">
          <div className="flex items-center gap-2">
            <FileCode2 className="h-4 w-4 text-blue-400" />
            <h2 className="text-sm font-semibold text-zinc-100">
              Why Card · {task.id}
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

        <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
          {/* Quote & Metadata */}
          <div className="space-y-2 rounded-xl border border-[#27272A] bg-[#111114] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-zinc-100">{task.text}</span>
              <span className="rounded border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 font-mono text-[10px] text-blue-300">
                {task.origin} · {Math.round(task.confidence * 100)}% conf
              </span>
            </div>
            <p className="rounded border-l-2 border-blue-500/50 pl-2.5 italic text-zinc-300">
              &ldquo;{task.quote}&rdquo;
            </p>
            <div className="flex flex-wrap gap-3 font-mono text-[11px] text-zinc-400">
              <span>Speaker: {task.speaker ?? "Unknown"}</span>
              <span>Meeting: {task.meeting_id}</span>
            </div>
          </div>

          {/* IST Date Trace */}
          <div className="space-y-1.5 rounded-xl border border-[#27272A] bg-[#111114] p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              IST Date Trace
            </div>
            <p className="font-mono text-zinc-200">{task.date_trace || "—"}</p>
            <div className="flex gap-4 font-mono text-[11px] text-zinc-400">
              <span>Original: {task.original_deadline_ist ?? "—"}</span>
              <span>Current: {task.deadline_ist ?? "—"}</span>
              <span>Slip: +{task.slip_days}d</span>
            </div>
          </div>

          {/* Guardrails & Strict ID Validator Log */}
          <div className="space-y-2 rounded-xl border border-[#27272A] bg-[#111114] p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Guardrails &amp; ID Validator Log
            </div>
            {task.guardrails.length === 0 && task.validator_logs.length === 0 ? (
              <p className="text-zinc-500">Clean extraction — 0 warnings.</p>
            ) : (
              <div className="space-y-1.5">
                {task.guardrails.map((g) => (
                  <div
                    key={g}
                    className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-1 font-mono text-[11px] text-amber-200"
                  >
                    {g}
                  </div>
                ))}
                {task.validator_logs.map((log, i) => (
                  <div
                    key={i}
                    className="rounded border border-amber-500/30 bg-orange-500/10 px-2 py-1 font-mono text-[11px] text-amber-200"
                  >
                    {log}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Full State History */}
          <div className="space-y-2 rounded-xl border border-[#27272A] bg-[#111114] p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              State History ({task.state_history.length})
            </div>
            <ul className="space-y-2">
              {task.state_history.map((h, i) => (
                <li
                  key={i}
                  className="rounded border border-[#27272A] bg-[#09090B] p-2.5"
                >
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="font-semibold text-zinc-200">
                      {h.from ?? "NEW"} → {h.to}
                    </span>
                    <span className="text-zinc-500">{h.actor}</span>
                  </div>
                  {h.note && <p className="mt-1 text-zinc-300">{h.note}</p>}
                  <p className="mt-0.5 font-mono text-[10px] text-zinc-500">
                    {h.timestamp}
                  </p>
                </li>
              ))}
            </ul>
          </div>

          {/* Raw JSON only shown in local non-production mode (Debug Off in Prod) */}
          {process.env.NODE_ENV !== "production" && (
            <div className="rounded-xl border border-[#27272A] bg-[#111114] p-3.5">
              <button
                type="button"
                onClick={() => setShowRawJson((v) => !v)}
                className="flex w-full items-center justify-between font-semibold text-zinc-200"
              >
                <span>Raw Task JSON (Dev Only)</span>
                {showRawJson ? (
                  <ChevronDown className="h-4 w-4 text-zinc-400" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-zinc-400" />
                )}
              </button>
              {showRawJson && (
                <pre className="mt-3 max-h-72 overflow-auto rounded-lg bg-[#09090B] p-3 font-mono text-[10px] text-zinc-300">
                  {JSON.stringify(task, null, 2)}
                </pre>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
