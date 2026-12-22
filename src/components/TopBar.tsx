"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Cpu,
  Database,
  GitFork,
  Globe2,
  LayoutList,
  LogIn,
  LogOut,
  RotateCcw,
  Shield,
  Smartphone,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import type { ClientAuthUser } from "@/components/AuthModal";
import type { FlashModelInfo } from "@/lib/gemini";
import { INDIC_LANGUAGES, type IndicLanguageId } from "@/lib/languages";
import type { StorageMode } from "@/lib/store";

interface TopBarProps {
  activeView: "board" | "graph";
  onChangeView: (view: "board" | "graph") => void;
  openClarificationCount: number;
  onOpenPhone: () => void;
  pendingPhoneCount: number;
  demoMode: boolean;
  onToggleDemoMode: () => void;
  activeModel: string;
  availableModels: FlashModelInfo[];
  selectedModelOverride: string;
  onChangeModelOverride: (modelId: string) => void;
  selectedLanguage: IndicLanguageId;
  onChangeLanguage: (lang: IndicLanguageId) => void;
  onReset: (adminToken?: string) => Promise<{ ok: boolean; status: number }>;
  persistenceWarning: boolean;
  storageMode: StorageMode;
  hasGeminiKey: boolean;
  authUser: ClientAuthUser | null;
  onOpenAuth: () => void;
  onLogout: () => Promise<void>;
}

export function TopBar({
  activeView,
  onChangeView,
  openClarificationCount,
  onOpenPhone,
  pendingPhoneCount,
  demoMode,
  onToggleDemoMode,
  activeModel,
  availableModels,
  selectedModelOverride,
  onChangeModelOverride,
  selectedLanguage,
  onChangeLanguage,
  onReset,
  persistenceWarning,
  storageMode,
  hasGeminiKey,
  authUser,
  onOpenAuth,
  onLogout,
}: TopBarProps) {
  const [resetOpen, setResetOpen] = useState(false);
  const [needsToken, setNeedsToken] = useState(false);
  const [tokenInput, setTokenInput] = useState("");
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);

  const handleConfirmReset = async () => {
    setResetting(true);
    setResetError(null);
    const res = await onReset(tokenInput || undefined);
    setResetting(false);
    if (!res.ok) {
      if (res.status === 401) {
        setNeedsToken(true);
        setResetError("Admin token required");
      } else {
        setResetError("Reset failed");
      }
    } else {
      setNeedsToken(false);
      setTokenInput("");
      setResetOpen(false);
    }
  };

  const storageMeta =
    storageMode === "firestore"
      ? {
          label: "Firestore Rules",
          cls: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
        }
      : storageMode === "disk"
        ? {
            label: "Local Disk",
            cls: "border-sky-500/30 bg-sky-500/10 text-sky-300",
          }
        : {
            label: "Memory",
            cls: "border-amber-500/30 bg-amber-500/10 text-amber-300",
          };

  return (
    <header className="sticky top-0 z-30 border-b border-sky-400/15 bg-[#090B12]/85 backdrop-blur-xl shadow-[0_6px_30px_rgba(0,0,0,0.45)]">
      {persistenceWarning && (
        <div className="flex items-center justify-center gap-2 border-b border-amber-500/30 bg-amber-500/15 px-4 py-1 text-[11px] font-medium text-amber-200">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span>
            Serverless runtime without Firebase — add FIREBASE_PROJECT_ID,
            FIREBASE_CLIENT_EMAIL &amp; FIREBASE_PRIVATE_KEY to persist across
            requests.
          </span>
        </div>
      )}

      <div className="mx-auto flex max-w-[1440px] flex-wrap lg:flex-nowrap items-center justify-between gap-2 px-3 sm:px-4 py-2.5">
        {/* Brand */}
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300 shadow-[0_0_14px_rgba(245,158,11,0.22)]">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span
                className="text-sm sm:text-base font-bold tracking-tight text-stone-100"
                style={{ fontFamily: "var(--font-space-grotesk)" }}
              >
                AfterMeet
              </span>
              <span className="hidden sm:inline-block whitespace-nowrap rounded border border-amber-400/35 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                STUDIO-3D
              </span>
            </div>
            <p className="hidden text-[11px] text-zinc-400 2xl:block">
              Remembers promises across Indian languages — closes only when
              unblocked.
            </p>
          </div>
        </div>

        {/* View Switcher */}
        <div className="flex items-center rounded-xl border border-white/10 bg-[#11131F]/90 p-0.5 shrink-0">
          <button
            type="button"
            onClick={() => onChangeView("board")}
            className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium transition ${
              activeView === "board"
                ? "bg-sky-400 text-slate-950 font-semibold shadow-[0_0_14px_rgba(56,189,248,0.35)]"
                : "text-zinc-400 hover:text-zinc-100"
            }`}
          >
            <LayoutList className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Triage &amp; 3D Board</span>
            <span className="md:hidden">Board</span>
            {openClarificationCount > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] font-bold ${
                  activeView === "board"
                    ? "bg-slate-950/20 text-slate-950"
                    : "bg-amber-500/25 text-amber-300"
                }`}
              >
                {openClarificationCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => onChangeView("graph")}
            className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium transition ${
              activeView === "graph"
                ? "bg-sky-400 text-slate-950 font-semibold shadow-[0_0_14px_rgba(56,189,248,0.35)]"
                : "text-zinc-400 hover:text-zinc-100"
            }`}
          >
            <GitFork className="h-3.5 w-3.5" />
            <span className="hidden md:inline">3D Graph &amp; Follow-Ups</span>
            <span className="md:hidden">3D Graph</span>
          </button>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {/* Language Matrix Selector */}
          <div className="hidden md:flex items-center gap-1 rounded-lg border border-white/10 bg-[#11131F] px-2 py-1">
            <Globe2 className="h-3.5 w-3.5 shrink-0 text-amber-300" />
            <select
              aria-label="Select Indian language matrix"
              value={selectedLanguage}
              onChange={(e) =>
                onChangeLanguage(e.target.value as IndicLanguageId)
              }
              className="max-w-[145px] truncate bg-transparent font-mono text-[11px] text-zinc-200 outline-none cursor-pointer"
            >
              {INDIC_LANGUAGES.map((lang) => (
                <option
                  key={lang.id}
                  value={lang.id}
                  className="bg-[#0B0D14] text-zinc-100"
                >
                  {lang.shortCode} · {lang.label}
                </option>
              ))}
            </select>
          </div>

          {/* Storage Pill */}
          <div
            className={`hidden xl:flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 font-mono text-[11px] ${storageMeta.cls}`}
            title={`Active persistence backend: ${storageMeta.label}`}
          >
            <Database className="h-3 w-3" />
            <span>{storageMeta.label}</span>
          </div>

          {/* Simulate Phone */}
          <button
            type="button"
            onClick={onOpenPhone}
            className="relative flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-sky-400/40 bg-sky-500/10 px-2.5 py-1.5 text-xs font-medium text-sky-300 transition hover:bg-sky-500/20"
          >
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sky-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-sky-400" />
            </span>
            <Smartphone className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Simulate Phone</span>
            {pendingPhoneCount > 0 && (
              <span className="rounded-full bg-sky-400 px-1.5 text-[10px] font-bold text-slate-950">
                {pendingPhoneCount}
              </span>
            )}
          </button>

          {/* Demo / Live Gemini Toggle */}
          <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#11131F] p-0.5">
            <button
              type="button"
              onClick={onToggleDemoMode}
              title={
                hasGeminiKey
                  ? "Toggle between Demo Mode and Live Gemini"
                  : "Demo Mode active (set GEMINI_API_KEY for Live Gemini)"
              }
              className={`flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                demoMode
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                  : "bg-amber-500/20 text-amber-200 border border-amber-400/40"
              }`}
            >
              <Cpu className="h-3 w-3" />
              <span className="hidden sm:inline">
                {demoMode ? "Demo Mode" : "Live Gemini"}
              </span>
            </button>

            <span className="hidden px-1 font-mono text-[10px] text-zinc-400 2xl:inline">
              {activeModel}
            </span>

            {!demoMode && availableModels.length > 0 && (
              <select
                aria-label="Select Gemini Flash model"
                value={selectedModelOverride}
                onChange={(e) => onChangeModelOverride(e.target.value)}
                className="hidden sm:block rounded bg-[#07080D] px-1.5 py-0.5 font-mono text-[10px] text-zinc-200 outline-none"
              >
                <option value="">Auto fallback</option>
                {availableModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Auth / Admin Link */}
          {authUser ? (
            <div className="flex items-center gap-1">
              {authUser.role === "admin" && (
                <Link
                  href="/admin"
                  className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 font-mono text-[11px] text-emerald-300 hover:bg-emerald-500/20"
                  title="Admin Console"
                >
                  <Shield className="h-3 w-3" />
                  Admin
                </Link>
              )}
              <button
                type="button"
                onClick={onLogout}
                className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#11131F] px-2 py-1 text-[11px] text-zinc-300 hover:text-white"
                title={`Signed in as ${authUser.email} (${authUser.role}) — Sign out`}
              >
                <LogOut className="h-3 w-3" />
                <span className="hidden xl:inline">{authUser.fullName.split(" ")[0]}</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="flex items-center gap-1 whitespace-nowrap rounded-lg border border-white/10 bg-[#11131F] px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:border-sky-400/40"
            >
              <LogIn className="h-3.5 w-3.5 text-sky-400" />
              <span className="hidden sm:inline">Sign In</span>
            </button>
          )}

          {/* Compact Popover Reset (never wraps header) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setResetOpen((o) => !o)}
              className="flex items-center gap-1 whitespace-nowrap rounded-lg border border-white/10 bg-[#11131F] px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-rose-500/40 hover:text-rose-200"
              title="Reset ledger"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>

            {resetOpen && (
              <div className="absolute right-0 top-full z-50 mt-2 w-64 rounded-xl border border-white/15 bg-[#0E111C]/95 p-3 shadow-2xl backdrop-blur-xl">
                <div className="text-xs font-semibold text-zinc-100">
                  Reset commitment ledger?
                </div>
                <p className="mt-1 text-[11px] text-zinc-400">
                  Restores initial Sprint 11 baseline (T0).
                </p>
                {needsToken && (
                  <input
                    type="password"
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="Admin token"
                    className="mt-2 w-full rounded-lg border border-white/10 bg-[#07080D] px-2.5 py-1 text-xs text-zinc-100 outline-none focus:border-amber-500"
                  />
                )}
                {resetError && (
                  <p className="mt-1.5 text-[11px] text-rose-400">
                    {resetError}
                  </p>
                )}
                <div className="mt-3 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setResetOpen(false)}
                    className="rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-white/5"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={resetting}
                    onClick={handleConfirmReset}
                    className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                  >
                    {resetting ? "Resetting..." : "Yes, reset"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
