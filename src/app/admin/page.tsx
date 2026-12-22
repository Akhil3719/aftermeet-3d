"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Database,
  Download,
  Lock,
  Mail,
  MessageCircle,
  ShieldCheck,
} from "lucide-react";
import { AuthModal, type ClientAuthUser } from "@/components/AuthModal";
import { SpatialBackdrop } from "@/components/SpatialBackdrop";
import type {
  AuditLogRecord,
  ContactSubmission,
  WhatsAppReviewItem,
} from "@/lib/store";

interface AdminOverviewData {
  storageMode: string;
  contacts: ContactSubmission[];
  whatsappReviews: WhatsAppReviewItem[];
  auditLogs: AuditLogRecord[];
  envStatus: {
    firebaseFirestore: boolean;
    firebaseAuth: boolean;
    geminiKey: boolean;
    sessionSecret: boolean;
    adminToken: boolean;
    gaAnalytics: boolean;
    paymentGateway: boolean;
    debugMode: boolean;
    nodeEnv: string;
  };
}

export default function AdminPage() {
  const [user, setUser] = useState<ClientAuthUser | null>(null);
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [adminToken, setAdminToken] = useState("");
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const loadOverview = useCallback(async (tokenOverride?: string) => {
    setAuthError(null);
    try {
      const meRes = await fetch("/api/auth/me", { cache: "no-store" });
      if (meRes.ok) {
        const meData = await meRes.json();
        setUser(meData.user);
      }

      const ovRes = await fetch("/api/admin/overview", {
        cache: "no-store",
        headers: tokenOverride ? { "x-admin-token": tokenOverride } : {},
      });
      if (!ovRes.ok) {
        const errData = await ovRes.json().catch(() => ({}));
        setOverview(null);
        setAuthError(errData.error || "Admin authentication required.");
        return;
      }
      const ovData = (await ovRes.json()) as AdminOverviewData;
      setOverview(ovData);
    } catch {
      setAuthError("Failed to connect to admin overview.");
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((meData) => {
        if (!cancelled && meData?.user) setUser(meData.user);
      })
      .catch(() => {});

    fetch("/api/admin/overview", { cache: "no-store" })
      .then(async (ovRes) => {
        if (cancelled) return;
        if (!ovRes.ok) {
          const errData = await ovRes.json().catch(() => ({}));
          setOverview(null);
          setAuthError(errData.error || "Admin authentication required.");
          return;
        }
        const ovData = (await ovRes.json()) as AdminOverviewData;
        setOverview(ovData);
      })
      .catch(() => {
        if (!cancelled) setAuthError("Failed to connect to admin overview.");
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleDownloadBackup = async () => {
    const res = await fetch("/api/admin/backup", {
      headers: adminToken ? { "x-admin-token": adminToken } : {},
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `aftermeet-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="relative min-h-screen bg-[#07080D] text-zinc-100">
      <SpatialBackdrop />
      <div className="relative z-10 mx-auto max-w-6xl px-4 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#11131F] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-sky-400/40"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Workspace
            </Link>
            <h1
              className="text-xl font-bold text-white"
              style={{ fontFamily: "var(--font-space-grotesk)" }}
            >
              Admin Security, Backups &amp; Inbox
            </h1>
          </div>

          <div className="flex items-center gap-2">
            {user ? (
              <span className="rounded-lg border border-sky-400/30 bg-sky-500/10 px-2.5 py-1 font-mono text-xs text-sky-200">
                {user.email} ({user.role})
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="rounded-xl bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
              >
                Sign In / Create Admin
              </button>
            )}
          </div>
        </div>

        {!overview ? (
          <div className="glass-panel mx-auto max-w-md space-y-4 rounded-2xl p-6 text-center">
            <Lock className="mx-auto h-8 w-8 text-amber-400" />
            <h2 className="text-base font-bold text-white">
              Protected Admin Route
            </h2>
            <p className="text-xs text-zinc-300">
              {authError ?? "Sign in with an admin account or supply ADMIN_RESET_TOKEN."}
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="w-full rounded-xl bg-amber-400 py-2 text-xs font-semibold text-zinc-950 font-bold"
              >
                Sign In / Register First Admin
              </button>
              <div className="flex gap-2 pt-2">
                <input
                  type="password"
                  value={adminToken}
                  onChange={(e) => setAdminToken(e.target.value)}
                  placeholder="Or paste x-admin-token"
                  className="flex-1 rounded-lg border border-white/10 bg-[#07080D] px-3 py-1.5 text-xs text-zinc-100 outline-none"
                />
                <button
                  type="button"
                  onClick={() => loadOverview(adminToken)}
                  className="rounded-lg border border-white/10 bg-[#11131F] px-3 py-1.5 text-xs text-zinc-200"
                >
                  Unlock
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Security & Env Matrix + Backup Export */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="glass-panel rounded-2xl p-4 md:col-span-2">
                <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-300">
                  <ShieldCheck className="h-4 w-4" />
                  Runtime Security &amp; Environment Check
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 font-mono text-[11px]">
                  {Object.entries(overview.envStatus).map(([k, v]) => (
                    <div
                      key={k}
                      className="flex items-center justify-between rounded-lg border border-white/10 bg-[#07080D]/80 px-2.5 py-1.5"
                    >
                      <span className="truncate text-zinc-400">{k}</span>
                      <span
                        className={
                          k === "debugMode"
                            ? !v
                              ? "text-emerald-400"
                              : "text-amber-300"
                            : v
                              ? "text-emerald-400"
                              : "text-amber-300"
                        }
                      >
                        {String(v)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="glass-panel flex flex-col justify-between rounded-2xl p-4">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
                    <Database className="h-4 w-4 text-emerald-400" />
                    Database Backups ({overview.storageMode})
                  </div>
                  <p className="mt-1.5 text-[11px] text-zinc-400">
                    Download a full JSON snapshot of tasks, decisions, contacts,
                    and WhatsApp review logs. For Cloud Firestore scheduled backups,
                    enable PITR &amp; daily exports in Firebase Console → Firestore → Backups.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export JSON Backup
                </button>
              </div>
            </div>

            {/* Contacts & WhatsApp Reviews */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="glass-panel rounded-2xl p-4">
                <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-zinc-100">
                  <Mail className="h-4 w-4 text-sky-400" />
                  Contact Form Submissions ({overview.contacts.length})
                </div>
                <div className="max-h-72 space-y-2 overflow-y-auto">
                  {overview.contacts.length === 0 ? (
                    <p className="text-xs text-zinc-500">
                      No contact submissions yet.
                    </p>
                  ) : (
                    overview.contacts.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-xl border border-white/10 bg-[#07080D]/80 p-3 text-xs"
                      >
                        <div className="flex justify-between font-semibold text-zinc-100">
                          <span>
                            {c.name} ({c.email})
                          </span>
                          <span className="font-mono text-[10px] text-sky-300">
                            {c.source_language}
                          </span>
                        </div>
                        <p className="mt-1 text-zinc-300">{c.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="glass-panel rounded-2xl p-4">
                <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-zinc-100">
                  <MessageCircle className="h-4 w-4 text-emerald-400" />
                  WhatsApp Review Queue ({overview.whatsappReviews.length})
                </div>
                <div className="max-h-72 space-y-2 overflow-y-auto">
                  {overview.whatsappReviews.length === 0 ? (
                    <p className="text-xs text-zinc-500">
                      No WhatsApp nudges reviewed yet.
                    </p>
                  ) : (
                    overview.whatsappReviews.map((w) => (
                      <div
                        key={w.id}
                        className="rounded-xl border border-white/10 bg-[#07080D]/80 p-3 text-xs"
                      >
                        <div className="flex justify-between font-mono text-[10px] text-emerald-300">
                          <span>
                            {w.task_id} · Stage {w.stage} → +{w.phone_e164}
                          </span>
                          <span>{w.status}</span>
                        </div>
                        <p className="mt-1 text-zinc-200">{w.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Security Audit Logs */}
            <div className="glass-panel rounded-2xl p-4">
              <div className="mb-3 text-xs font-semibold text-zinc-100">
                Recent Security Audit Trail ({overview.auditLogs.length})
              </div>
              <div className="max-h-60 space-y-1.5 overflow-y-auto font-mono text-[11px]">
                {overview.auditLogs.map((a) => (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#07080D]/80 px-3 py-1.5"
                  >
                    <span className="text-sky-300">{a.action}</span>
                    <span className="text-zinc-300">{a.actor}</span>
                    <span className="text-zinc-500">
                      {a.resource} · ip:{a.ip_hash}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={(u) => {
          setUser(u);
          void loadOverview(adminToken);
        }}
      />
    </div>
  );
}
