"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  MessageCircle,
  Send,
  ShieldAlert,
} from "lucide-react";
import type { FollowUpItem } from "@/types/vachan";

interface FollowUpPanelProps {
  followUps: FollowUpItem[];
  simulatedNowIso: string;
}

export function FollowUpPanel({
  followUps,
  simulatedNowIso,
}: FollowUpPanelProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [phoneInput, setPhoneInput] = useState("+91");
  const [draftMessage, setDraftMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{
    id: string;
    ok: boolean;
    text: string;
    waUrl?: string;
  } | null>(null);

  const openReviewer = (item: FollowUpItem) => {
    setActiveId(item.id);
    setDraftMessage(item.message);
    setFeedback(null);
  };

  const handleDispatchWhatsApp = async (
    item: FollowUpItem,
    action: "approve_and_send" | "save_review"
  ) => {
    setSending(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskId: item.task_id,
          recipient: item.recipient,
          phone: phoneInput,
          stage: item.stage,
          message: draftMessage || item.message,
          action,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          id: item.id,
          ok: false,
          text: data.error || "WhatsApp review failed.",
        });
        return;
      }

      setFeedback({
        id: item.id,
        ok: true,
        text:
          action === "approve_and_send"
            ? "WhatsApp review logged & link ready."
            : "Saved to WhatsApp review queue.",
        waUrl: data.waUrl,
      });

      if (action === "approve_and_send" && data.waUrl) {
        window.open(data.waUrl, "_blank", "noopener,noreferrer");
      }
    } catch {
      setFeedback({
        id: item.id,
        ok: false,
        text: "Network error while saving WhatsApp review.",
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="glass-panel flex h-[580px] flex-col rounded-2xl">
      <div className="border-b border-white/10 px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-zinc-100">
              Follow-Up &amp; WhatsApp Review
            </h2>
          </div>
          <span className="rounded border border-white/10 bg-[#07080D] px-2 py-0.5 font-mono text-[10px] text-zinc-400">
            {followUps.length} active
          </span>
        </div>
        <p className="mt-1 font-mono text-[11px] text-zinc-500">
          Clock (IST): {simulatedNowIso}
        </p>
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5">
        {followUps.length === 0 ? (
          <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-zinc-400">
            No follow-ups triggered at this simulated timestamp. Scrub the
            Time-Travel slider forward (+24h..+96h) to review and send Stage 1
            → Stage 2 → Stage 3 WhatsApp nudges.
          </div>
        ) : (
          followUps.map((item) => {
            const isStage3 = item.stage === 3;
            const isStage2 = item.stage === 2;
            const isReviewOpen = activeId === item.id;

            return (
              <div
                key={item.id}
                className={`rounded-xl border p-3 ${
                  isStage3
                    ? "border-red-500/40 bg-red-500/10"
                    : isStage2
                      ? "border-amber-500/40 bg-amber-500/10"
                      : "border-sky-500/30 bg-sky-500/10"
                }`}
              >
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {isStage3 ? (
                      <ShieldAlert className="h-3.5 w-3.5 text-red-400" />
                    ) : isStage2 ? (
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                    ) : (
                      <Clock className="h-3.5 w-3.5 text-sky-400" />
                    )}
                    <span className="font-mono text-[11px] font-semibold text-zinc-100">
                      Stage {item.stage} · {item.stage_label}
                    </span>
                  </div>
                  <span className="rounded border border-white/10 bg-[#07080D] px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                    To: {item.recipient} (
                    {item.recipient_role === "downstream_owner"
                      ? "Downstream"
                      : "Owner"}
                    )
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-zinc-200">
                  {item.message}
                </p>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-zinc-400">
                  <span>
                    Task: {item.task_id} ·{" "}
                    {item.hours_to_deadline >= 0
                      ? `+${item.hours_to_deadline}h left`
                      : `${item.hours_to_deadline}h overdue`}
                  </span>

                  <button
                    type="button"
                    onClick={() =>
                      isReviewOpen ? setActiveId(null) : openReviewer(item)
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
                  >
                    <MessageCircle className="h-3 w-3" />
                    {isReviewOpen ? "Close Review" : "Review & WhatsApp"}
                  </button>
                </div>

                {isReviewOpen && (
                  <div className="mt-3 space-y-2 rounded-lg border border-white/10 bg-[#07080D]/90 p-2.5">
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase text-zinc-400">
                        Recipient WhatsApp (India / E.164)
                      </label>
                      <input
                        type="tel"
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        placeholder="+919876543210"
                        className="w-full rounded-lg border border-white/10 bg-[#11131F] px-2.5 py-1 font-mono text-xs text-zinc-100 outline-none focus:border-emerald-400"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase text-zinc-400">
                        Review / Edit Message Before Sending
                      </label>
                      <textarea
                        rows={2}
                        value={draftMessage}
                        onChange={(e) => setDraftMessage(e.target.value)}
                        className="w-full rounded-lg border border-white/10 bg-[#11131F] p-2 text-xs text-zinc-100 outline-none focus:border-emerald-400"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={sending}
                        onClick={() =>
                          handleDispatchWhatsApp(item, "approve_and_send")
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1 text-[11px] font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                      >
                        <Send className="h-3 w-3" />
                        {sending ? "Opening..." : "Approve & Open WhatsApp"}
                      </button>
                      <button
                        type="button"
                        disabled={sending}
                        onClick={() =>
                          handleDispatchWhatsApp(item, "save_review")
                        }
                        className="rounded-lg border border-white/10 bg-[#11131F] px-2.5 py-1 text-[11px] text-zinc-200 hover:border-zinc-500 disabled:opacity-50"
                      >
                        Save Review Only
                      </button>
                    </div>

                    {feedback?.id === item.id && (
                      <div
                        className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[11px] ${
                          feedback.ok
                            ? "bg-emerald-500/15 text-emerald-200"
                            : "bg-rose-500/15 text-rose-200"
                        }`}
                      >
                        <span className="flex items-center gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          {feedback.text}
                        </span>
                        {feedback.waUrl && (
                          <a
                            href={feedback.waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline font-semibold"
                          >
                            Launch wa.me →
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
