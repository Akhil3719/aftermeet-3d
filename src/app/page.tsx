"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Clock, GitCommit, Mail, MessageCircle, Skull, X } from "lucide-react";
import { AuthModal, type ClientAuthUser } from "@/components/AuthModal";
import { BlastRadiusGraph } from "@/components/BlastRadiusGraph";
import { ClarificationQueue } from "@/components/ClarificationQueue";
import { FollowUpPanel } from "@/components/FollowUpPanel";
import { IngestPanel } from "@/components/IngestPanel";
import { PhoneSimulatorDrawer } from "@/components/PhoneSimulatorDrawer";
import { SpatialBackdrop } from "@/components/SpatialBackdrop";
import { TaskBoard } from "@/components/TaskBoard";
import { TopBar } from "@/components/TopBar";
import { WhyCardDrawer } from "@/components/WhyCardDrawer";
import { addDaysIst } from "@/lib/dateResolver";
import type { FlashModelInfo } from "@/lib/gemini";
import type { IndicLanguageId } from "@/lib/languages";
import { computeCriticalPathImpact, evaluateFollowUps } from "@/lib/orchestrator";
import type { StorageMode } from "@/lib/store";
import type {
  ClarificationResolutionPayload,
  LedgerState,
  Task,
  TaskActionPayload,
} from "@/types/vachan";

const TIME_STOPS = [
  { offsetHours: 0, label: "Now (0h)" },
  { offsetHours: 24, label: "+24h" },
  { offsetHours: 48, label: "+48h" },
  { offsetHours: 72, label: "+72h" },
  { offsetHours: 96, label: "+96h" },
] as const;

interface ToastItem {
  id: number;
  kind: "info" | "error";
  text: string;
}

export default function HomePage() {
  const [state, setState] = useState<LedgerState | null>(null);
  const [persistenceWarning, setPersistenceWarning] = useState(false);
  const [storageMode, setStorageMode] = useState<StorageMode>("memory");
  const [hasGeminiKey, setHasGeminiKey] = useState(false);
  const [activeModel, setActiveModel] = useState("demo-mode");
  const [defaultModel, setDefaultModel] = useState("gemini-2.5-flash");
  const [availableModels, setAvailableModels] = useState<FlashModelInfo[]>([]);
  const [selectedModelOverride, setSelectedModelOverride] = useState("");
  const [selectedLanguage, setSelectedLanguage] =
    useState<IndicLanguageId>("auto");
  const [demoMode, setDemoMode] = useState(true);
  const [activeView, setActiveView] = useState<"board" | "graph">("board");
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [whyTaskId, setWhyTaskId] = useState<string | null>(null);
  const [ingesting, setIngesting] = useState(false);
  const [ingestError, setIngestError] = useState<string | null>(null);
  const [timeStopIndex, setTimeStopIndex] = useState(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [authUser, setAuthUser] = useState<ClientAuthUser | null>(null);
  const [authOpen, setAuthOpen] = useState(false);

  const pushToast = useCallback((kind: "info" | "error", text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-2), { id, kind, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/state", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setState(data.state);
        setPersistenceWarning(Boolean(data.persistenceWarning));
        if (data.storageMode) setStorageMode(data.storageMode);
        setHasGeminiKey(Boolean(data.hasGeminiKey));
        if (data.defaultModel) {
          setDefaultModel(data.defaultModel);
        }
      })
      .catch(() => {});

    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.user) {
          setAuthUser(data.user);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!demoMode && hasGeminiKey && availableModels.length === 0) {
      fetch("/api/models", { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => {
          if (Array.isArray(d.models)) {
            setAvailableModels(d.models);
          }
        })
        .catch(() => {});
    }
  }, [demoMode, hasGeminiKey, availableModels.length]);

  const handleToggleDemoMode = () => {
    setDemoMode((prev) => {
      const next = !prev;
      setActiveModel(next ? "demo-mode" : selectedModelOverride || defaultModel);
      return next;
    });
    setIngestError(null);
  };

  const handleIngest = async (payload: {
    transcript: string;
    meetingTitle: string;
    meetingDateIst: string;
    languageHint: IndicLanguageId;
  }) => {
    setIngesting(true);
    setIngestError(null);
    try {
      const res = await fetch("/api/meetings/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          demoMode,
          modelOverride: selectedModelOverride || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const errMsg = data.error || "Failed to ingest meeting.";
        setIngestError(errMsg);
        pushToast("error", errMsg);
        return;
      }
      setState(data.state);
      setPersistenceWarning(Boolean(data.persistenceWarning));
      if (data.storageMode) setStorageMode(data.storageMode);
      if (data.modelUsed) {
        setActiveModel(data.modelUsed);
      }
      pushToast(
        "info",
        `Ingested ${data.meeting?.id ?? "meeting"} (${data.modelUsed ?? "ready"})`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Network error during ingest.";
      setIngestError(msg);
      pushToast("error", msg);
    } finally {
      setIngesting(false);
    }
  };

  const handleUploadMedia = async (payload: {
    file: File;
    meetingTitle: string;
    meetingDateIst: string;
    languageHint: IndicLanguageId;
    speakerRolesHint: string;
  }) => {
    setIngesting(true);
    setIngestError(null);
    try {
      const form = new FormData();
      form.append("file", payload.file);
      form.append("meetingTitle", payload.meetingTitle);
      form.append("meetingDateIst", payload.meetingDateIst);
      form.append("languageHint", payload.languageHint);
      form.append("speakerRolesHint", payload.speakerRolesHint);
      form.append("demoMode", String(demoMode));

      const res = await fetch("/api/meetings/upload", {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        const errMsg = data.error || "Failed to transcribe recording.";
        setIngestError(errMsg);
        pushToast("error", errMsg);
        return;
      }
      setState(data.state);
      setPersistenceWarning(Boolean(data.persistenceWarning));
      if (data.storageMode) setStorageMode(data.storageMode);
      if (data.modelUsed) setActiveModel(data.modelUsed);
      pushToast(
        "info",
        `Transcribed ${data.meeting?.id ?? "recording"} & assigned ${
          Array.isArray(data.speakerRoles) ? data.speakerRoles.length : 0
        } role(s)`
      );
      return { transcript: data.transcript as string | undefined };
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Network error uploading recording.";
      setIngestError(msg);
      pushToast("error", msg);
    } finally {
      setIngesting(false);
    }
  };

  const handleTaskAction = async (
    taskId: string,
    payload: TaskActionPayload
  ) => {
    try {
      const res = await fetch(
        `/api/tasks/${encodeURIComponent(taskId)}/action`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        pushToast("error", data.error || `Action failed on ${taskId}`);
        return;
      }
      setState(data.state);
      setPersistenceWarning(Boolean(data.persistenceWarning));
      if (data.storageMode) setStorageMode(data.storageMode);
      pushToast("info", `${taskId} updated (${payload.action})`);
    } catch (err) {
      pushToast(
        "error",
        err instanceof Error ? err.message : "Network error updating task."
      );
    }
  };

  const handleResolveClarification = async (
    id: string,
    payload: ClarificationResolutionPayload
  ) => {
    try {
      const res = await fetch(
        `/api/clarifications/${encodeURIComponent(id)}/resolve`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        pushToast("error", data.error || `Failed to resolve ${id}`);
        return;
      }
      setState(data.state);
      setPersistenceWarning(Boolean(data.persistenceWarning));
      if (data.storageMode) setStorageMode(data.storageMode);
      pushToast("info", `Clarification ${id} resolved`);
    } catch (err) {
      pushToast(
        "error",
        err instanceof Error
          ? err.message
          : "Network error resolving clarification."
      );
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setAuthUser(null);
    pushToast("info", "Signed out");
  };

  const handleReset = async (adminToken?: string) => {
    const res = await fetch("/api/state", {
      method: "DELETE",
      headers: adminToken ? { "x-admin-token": adminToken } : {},
    });
    if (!res.ok) {
      pushToast(
        "error",
        res.status === 401 || res.status === 403
          ? "Admin sign-in or ADMIN_RESET_TOKEN required to reset."
          : "Reset failed."
      );
      return { ok: false, status: res.status };
    }
    const data = await res.json();
    setState(data.state);
    setPersistenceWarning(Boolean(data.persistenceWarning));
    if (data.storageMode) setStorageMode(data.storageMode);
    setIngestError(null);
    setTimeStopIndex(0);
    setWhyTaskId(null);
    pushToast("info", "Ledger reset to Sprint 11 baseline (T0)");
    return { ok: true, status: res.status };
  };

  const simulatedNowIso = useMemo(() => {
    const meetings = state?.meetings ?? [];
    const latestDateIst =
      meetings.length > 0
        ? meetings[meetings.length - 1].date_ist
        : "2026-11-30";
    const offsetDays = Math.floor(TIME_STOPS[timeStopIndex].offsetHours / 24);
    const targetDate =
      offsetDays > 0 ? addDaysIst(latestDateIst, offsetDays) : latestDateIst;
    return `${targetDate}T10:00:00+05:30`;
  }, [state?.meetings, timeStopIndex]);

  const criticalPathImpact = useMemo(() => {
    if (!state) {
      return {
        baselineLaunchDateIst: null,
        projectedLaunchDateIst: null,
        launchImpactDays: 0,
        impactedTaskIds: [],
        criticalPathIds: [],
      };
    }
    return computeCriticalPathImpact(state, simulatedNowIso);
  }, [state, simulatedNowIso]);

  const followUps = useMemo(() => {
    if (!state) return [];
    return evaluateFollowUps(state, simulatedNowIso);
  }, [state, simulatedNowIso]);

  const pendingPhoneCount = useMemo(() => {
    if (!state) return 0;
    return state.tasks.filter(
      (t) =>
        t.state === "PendingAccept" ||
        t.state === "Countered" ||
        t.state === "DeclaredDone"
    ).length;
  }, [state]);

  const openClarificationCount = useMemo(() => {
    if (!state) return 0;
    return state.clarifications.filter((c) => !c.resolved).length;
  }, [state]);

  const hasConfirmedLoop = useMemo(() => {
    if (!state) return false;
    return state.tasks.some((t) => t.state === "Confirmed");
  }, [state]);

  const handleInspectWhy = useCallback((t: Task) => {
    setWhyTaskId(t.id);
  }, []);

  const whyTask: Task | null = useMemo(() => {
    if (!state || !whyTaskId) return null;
    return state.tasks.find((t) => t.id === whyTaskId) ?? null;
  }, [state, whyTaskId]);

  const unresolvedContradictions = useMemo(() => {
    if (!state) return new Map<string, string>();
    const map = new Map<string, string>();
    for (const c of state.clarifications) {
      if (!c.resolved && c.kind === "decision_reversal") {
        map.set(c.id, c.decision_id ?? "D1");
      }
    }
    return map;
  }, [state]);

  return (
    <div className="relative flex min-h-screen w-full flex-col overflow-x-hidden bg-[#07080D] text-zinc-100">
      <SpatialBackdrop />

      <div className="relative z-10 flex min-h-screen w-full min-w-0 flex-col">
        <TopBar
          activeView={activeView}
          onChangeView={setActiveView}
          openClarificationCount={openClarificationCount}
          onOpenPhone={() => setPhoneOpen(true)}
          pendingPhoneCount={pendingPhoneCount}
          demoMode={demoMode}
          onToggleDemoMode={handleToggleDemoMode}
          activeModel={
            demoMode ? "demo-mode" : selectedModelOverride || activeModel
          }
          availableModels={availableModels}
          selectedModelOverride={selectedModelOverride}
          onChangeModelOverride={(m) => {
            setSelectedModelOverride(m);
            setActiveModel(m || defaultModel);
          }}
          selectedLanguage={selectedLanguage}
          onChangeLanguage={setSelectedLanguage}
          onReset={handleReset}
          persistenceWarning={persistenceWarning}
          storageMode={storageMode}
          hasGeminiKey={hasGeminiKey}
          authUser={authUser}
          onOpenAuth={() => setAuthOpen(true)}
          onLogout={handleLogout}
        />

        <main className="mx-auto w-full min-w-0 max-w-[1440px] flex-1 space-y-5 px-3 sm:px-4 py-5">
          {!state ? (
            <div className="glass-panel rounded-2xl p-8 text-center font-mono text-xs text-sky-300">
              Loading AfterMeet 3D Commitment Ledger...
            </div>
          ) : activeView === "board" ? (
            <>
              <IngestPanel
                onIngest={handleIngest}
                onUploadMedia={handleUploadMedia}
                ingesting={ingesting}
                ingestedMeetingCount={state.meetings.length}
                openClarificationCount={openClarificationCount}
                hasConfirmedLoop={hasConfirmedLoop}
                activeView={activeView}
                selectedLanguage={selectedLanguage}
                onChangeLanguage={setSelectedLanguage}
                people={state.people}
                error={ingestError}
              />

              {/* Cross-Meeting Memory Banner */}
              {state.alerts.length > 0 && (
                <section className="glass-panel rounded-2xl p-4">
                  <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-300">
                    <GitCommit className="h-3.5 w-3.5 text-amber-400" />
                    Cross-Meeting Intelligence
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
                    {state.alerts.map((alert) => {
                      const clarPending =
                        alert.clarification_id &&
                        unresolvedContradictions.has(alert.clarification_id);

                      return (
                        <div
                          key={alert.id}
                          className={`flex flex-col justify-between gap-2 rounded-xl border p-3 text-xs ${
                            alert.kind === "drift"
                              ? "border-red-500/40 bg-red-500/10"
                              : alert.kind === "contradiction"
                                ? "border-amber-500/40 bg-amber-500/10"
                                : "border-zinc-600 bg-zinc-900/80"
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5 font-semibold text-zinc-100">
                              {alert.kind === "zombie" ? (
                                <Skull className="h-3.5 w-3.5 text-zinc-400" />
                              ) : (
                                <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                              )}
                              <span>{alert.title}</span>
                            </div>
                            <p className="text-[11px] text-zinc-300">
                              {alert.detail}
                            </p>
                          </div>

                          {alert.kind === "contradiction" &&
                            alert.clarification_id &&
                            clarPending && (
                              <div className="flex gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleResolveClarification(
                                      alert.clarification_id!,
                                      { decisionAction: "reopen" }
                                    )
                                  }
                                  className="rounded-lg border border-amber-500/40 bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/30"
                                >
                                  Reopen {alert.decision_id ?? "D1"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleResolveClarification(
                                      alert.clarification_id!,
                                      { decisionAction: "keep" }
                                    )
                                  }
                                  className="rounded-lg border border-white/10 bg-[#07080D] px-2.5 py-1 text-[11px] text-zinc-200 hover:border-zinc-500"
                                >
                                  Keep {alert.decision_id ?? "D1"}
                                </button>
                              </div>
                            )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              <ClarificationQueue
                clarifications={state.clarifications}
                onResolve={handleResolveClarification}
              />

              <TaskBoard
                tasks={state.tasks}
                decisions={state.decisions}
                parkedIdeas={state.parkedIdeas}
                onTaskAction={handleTaskAction}
                onInspectWhy={handleInspectWhy}
              />
            </>
          ) : (
            <div className="space-y-4">
              {/* Time-Travel Slider + Critical-Path Launch-Impact Banner */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="glass-panel flex flex-col justify-between gap-2 rounded-2xl p-4 lg:col-span-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                      <Clock className="h-4 w-4 text-sky-400" />
                      IST Time-Travel Simulator
                    </div>
                    <span className="font-mono text-xs text-sky-300">
                      {TIME_STOPS[timeStopIndex].label}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 pt-1">
                    {TIME_STOPS.map((stop, idx) => (
                      <button
                        key={stop.label}
                        type="button"
                        onClick={() => setTimeStopIndex(idx)}
                        className={`flex-1 rounded-lg border py-1.5 font-mono text-[11px] transition ${
                          timeStopIndex === idx
                            ? "border-sky-400 bg-sky-500/20 font-semibold text-sky-200"
                            : "border-white/10 bg-[#07080D] text-zinc-400 hover:border-zinc-600"
                        }`}
                      >
                        {stop.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div
                  className={`glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 lg:col-span-7 ${
                    criticalPathImpact.launchImpactDays > 0
                      ? "!border-rose-500/45 !bg-rose-950/35"
                      : "!border-emerald-500/35 !bg-emerald-950/25"
                  }`}
                >
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      Critical-Path Launch Impact
                    </div>
                    <div className="mt-1 flex flex-wrap items-baseline gap-2">
                      <span className="text-lg font-bold text-zinc-100">
                        {criticalPathImpact.launchImpactDays > 0
                          ? `+${criticalPathImpact.launchImpactDays} day${criticalPathImpact.launchImpactDays === 1 ? "" : "s"} Launch Slip`
                          : "On Track (0d Slip)"}
                      </span>
                      {criticalPathImpact.impactedTaskIds.length > 0 && (
                        <span className="font-mono text-xs text-rose-300">
                          Impacted:{" "}
                          {criticalPathImpact.impactedTaskIds.join(", ")}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex gap-4 font-mono text-xs">
                    <div>
                      <div className="text-[10px] text-zinc-400">Baseline</div>
                      <div className="text-zinc-200">
                        {criticalPathImpact.baselineLaunchDateIst ?? "—"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-zinc-400">Projected</div>
                      <div
                        className={
                          criticalPathImpact.launchImpactDays > 0
                            ? "font-semibold text-rose-300"
                            : "font-semibold text-emerald-300"
                        }
                      >
                        {criticalPathImpact.projectedLaunchDateIst ?? "—"}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 40% Follow-Ups / 60% 3D Blast-Radius Graph */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="lg:col-span-5">
                  <FollowUpPanel
                    followUps={followUps}
                    simulatedNowIso={simulatedNowIso}
                  />
                </div>
                <div className="lg:col-span-7">
                  <BlastRadiusGraph
                    tasks={state.tasks}
                    criticalPathImpact={criticalPathImpact}
                    simulatedNowIso={simulatedNowIso}
                    onTaskAction={handleTaskAction}
                    onInspectWhy={handleInspectWhy}
                  />
                </div>
              </div>
            </div>
          )}
        </main>

        <footer className="border-t border-white/10 bg-[#07080D]/80 px-4 py-4 backdrop-blur">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 text-xs text-zinc-400">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-semibold text-zinc-200">AfterMeet 3D</span>
              <span>·</span>
              <Link href="/pricing" className="hover:text-sky-300">
                Pricing &amp; Checkout
              </Link>
              <span>·</span>
              <Link href="/contact" className="hover:text-sky-300">
                Contact Form
              </Link>
              <span>·</span>
              <Link href="/admin" className="hover:text-sky-300">
                Admin &amp; Backups
              </Link>
              <span>·</span>
              <Link href="/extension" className="hover:text-sky-300">
                Chrome Extension
              </Link>
              <span>·</span>
              <Link href="/sitemap.xml" className="hover:text-sky-300">
                Sitemap
              </Link>
            </div>
            <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
              <a
                href={`mailto:${process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || "hello@aftermeet.in"}`}
                className="inline-flex items-center gap-1 text-sky-300 hover:underline"
              >
                <Mail className="h-3.5 w-3.5" />
                {process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || "hello@aftermeet.in"}
              </a>
              <a
                href={`https://wa.me/919876543210?text=${encodeURIComponent(
                  "Hi AfterMeet team, I want to onboard our engineering squad."
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-emerald-300 hover:bg-emerald-500/20"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                WhatsApp Support
              </a>
            </div>
          </div>
        </footer>
      </div>

      {/* Mobile-Safe Bottom-Right Toast Stack (avoids header & bottom-left Netlify badge) */}
      {toasts.length > 0 && (
        <div className="pointer-events-none fixed bottom-5 right-4 z-40 flex max-w-xs flex-col gap-2">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`pointer-events-auto flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs shadow-2xl backdrop-blur-xl ${
                toast.kind === "error"
                  ? "border-rose-500/50 bg-rose-950/90 text-rose-100"
                  : "border-sky-400/35 bg-[#0B0F1A]/90 text-sky-100"
              }`}
            >
              <span className="flex items-center gap-1.5">
                {toast.kind === "error" ? (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                )}
                <span>{toast.text}</span>
              </span>
              <button
                type="button"
                onClick={() =>
                  setToasts((prev) => prev.filter((t) => t.id !== toast.id))
                }
                className="text-zinc-400 hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      <PhoneSimulatorDrawer
        open={phoneOpen}
        onClose={() => setPhoneOpen(false)}
        tasks={state?.tasks ?? []}
        onTaskAction={handleTaskAction}
      />

      <WhyCardDrawer task={whyTask} onClose={() => setWhyTaskId(null)} />

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={(user) => {
          setAuthUser(user);
          pushToast("info", `Signed in as ${user.fullName} (${user.role})`);
        }}
      />
    </div>
  );
}
