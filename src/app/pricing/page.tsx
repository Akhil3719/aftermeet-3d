"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, CreditCard, ShieldCheck } from "lucide-react";
import { SpatialBackdrop } from "@/components/SpatialBackdrop";

const PLANS = [
  {
    id: "starter" as const,
    name: "Starter Team",
    priceInr: "₹0",
    period: "/month",
    seats: "Up to 5 teammates",
    features: [
      "Hinglish + 11 Indian code-mixed languages",
      "Clarification Queue + Satisfaction Loop",
      "3D Blast-Radius Topology Graph",
    ],
  },
  {
    id: "pro" as const,
    name: "Pro Multilingual",
    priceInr: "₹2,499",
    period: "/month",
    seats: "Up to 25 teammates",
    highlighted: true,
    features: [
      "Everything in Starter + Live Gemini Flash extraction",
      "Firebase Cloud Firestore + Security Rules persistence",
      "WhatsApp Stage 1–3 review & dispatch workflow",
    ],
  },
  {
    id: "enterprise" as const,
    name: "Enterprise India Stack",
    priceInr: "₹9,999",
    period: "/month",
    seats: "Up to 150 teammates",
    features: [
      "Automated Cloud Firestore backups & audit exports",
      "Custom domain email & SSO / RBAC policies",
      "Priority onboarding across engineering squads",
    ],
  },
];

export default function PricingPage() {
  const [selectedPlan, setSelectedPlan] = useState<
    "starter" | "pro" | "enterprise"
  >("pro");
  const [workspaceName, setWorkspaceName] = useState("");
  const [billingEmail, setBillingEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<{
    ok: boolean;
    message: string;
    orderRef?: string;
    mode?: string;
  } | null>(null);

  const handleCheckoutTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setReceipt(null);
    try {
      const res = await fetch("/api/checkout/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: selectedPlan,
          workspaceName,
          billingEmail,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setReceipt({
          ok: false,
          message: data.error || "Checkout test failed.",
        });
        return;
      }
      setReceipt({
        ok: true,
        orderRef: data.orderRef,
        mode: data.mode,
        message: `${data.plan.name} (₹${data.plan.monthlyInr}/mo) — ${data.note}`,
      });
    } catch {
      setReceipt({ ok: false, message: "Network error during checkout test." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-[#07080D] text-zinc-100">
      <SpatialBackdrop />
      <div className="relative z-10 mx-auto max-w-5xl px-4 py-8 space-y-8">
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#11131F] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-sky-400/40"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to AfterMeet 3D
          </Link>
          <div className="flex items-center gap-2 font-mono text-xs text-zinc-400">
            <Link href="/contact" className="hover:text-sky-300">
              Contact
            </Link>
            <span>·</span>
            <Link href="/admin" className="hover:text-sky-300">
              Admin Security
            </Link>
          </div>
        </div>

        <div className="text-center space-y-2">
          <h1
            className="text-3xl font-bold text-white"
            style={{ fontFamily: "var(--font-space-grotesk)" }}
          >
            Plans &amp; Payment Checkout Readiness
          </h1>
          <p className="text-xs text-zinc-400">
            Server-validated INR pricing — no client-side amount tampering.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {PLANS.map((plan) => (
            <div
              key={plan.id}
              onClick={() => setSelectedPlan(plan.id)}
              className={`glass-panel cursor-pointer rounded-2xl p-5 transition ${
                selectedPlan === plan.id
                  ? "!border-sky-400 shadow-[0_0_25px_-10px_rgba(56,189,248,0.5)]"
                  : "hover:border-white/25"
              }`}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-zinc-100">{plan.name}</h2>
                {plan.highlighted && (
                  <span className="rounded bg-sky-500/20 px-2 py-0.5 font-mono text-[10px] font-semibold text-sky-300">
                    POPULAR
                  </span>
                )}
              </div>
              <div className="mt-3 flex items-baseline gap-1">
                <span className="text-2xl font-bold text-white">
                  {plan.priceInr}
                </span>
                <span className="text-xs text-zinc-400">{plan.period}</span>
              </div>
              <div className="mt-1 font-mono text-[11px] text-sky-300">
                {plan.seats}
              </div>
              <ul className="mt-4 space-y-2 text-xs text-zinc-300">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <form
          onSubmit={handleCheckoutTest}
          className="glass-panel mx-auto max-w-xl space-y-4 rounded-2xl p-6"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-sky-400" />
              <h3 className="text-sm font-bold text-zinc-100">
                Test Checkout Session ({selectedPlan.toUpperCase()})
              </h3>
            </div>
            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Server-Computed Price
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] uppercase tracking-wider text-zinc-400">
                Workspace Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={workspaceName}
                onChange={(e) => setWorkspaceName(e.target.value)}
                placeholder="Acme India Squad"
                className="w-full rounded-lg border border-white/10 bg-[#07080D] px-3 py-2 text-xs text-zinc-100 outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] uppercase tracking-wider text-zinc-400">
                Billing Email
              </label>
              <input
                type="email"
                required
                value={billingEmail}
                onChange={(e) => setBillingEmail(e.target.value)}
                placeholder="finance@company.in"
                className="w-full rounded-lg border border-white/10 bg-[#07080D] px-3 py-2 text-xs text-zinc-100 outline-none focus:border-sky-400"
              />
            </div>
          </div>

          {receipt && (
            <div
              className={`rounded-xl border p-3 text-xs ${
                receipt.ok
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-100"
                  : "border-rose-500/40 bg-rose-500/10 text-rose-200"
              }`}
            >
              {receipt.orderRef && (
                <div className="mb-1 font-mono text-[11px] font-bold text-emerald-300">
                  Order Ref: {receipt.orderRef} ({receipt.mode})
                </div>
              )}
              <p>{receipt.message}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-amber-400 py-2.5 text-xs font-semibold text-zinc-950 font-bold hover:brightness-110 disabled:opacity-50"
          >
            {busy ? "Verifying checkout..." : "Verify & Create Checkout Session"}
          </button>
        </form>
      </div>
    </div>
  );
}
