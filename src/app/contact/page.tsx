"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Mail,
  MessageCircle,
  Send,
  ShieldCheck,
} from "lucide-react";
import { SpatialBackdrop } from "@/components/SpatialBackdrop";
import { INDIC_LANGUAGES } from "@/lib/languages";

const CONTACT_EMAIL =
  process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || "hello@aftermeet.in";

export default function ContactPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [phoneWhatsapp, setPhoneWhatsapp] = useState("+91");
  const [sourceLanguage, setSourceLanguage] = useState("auto");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState(""); // Honeypot
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setResult(null);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          company,
          phoneWhatsapp,
          sourceLanguage,
          message,
          website,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setResult({
          ok: false,
          text: data.error || "Could not submit your request.",
        });
        return;
      }
      setResult({
        ok: true,
        text: `Submitted (Ref: ${data.id}). Our team will reply from ${data.contactEmail}.`,
      });
      setName("");
      setEmail("");
      setCompany("");
      setMessage("");
    } catch {
      setResult({
        ok: false,
        text: "Network error while sending contact form.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappDirectHref = `https://wa.me/919876543210?text=${encodeURIComponent(
    "Hi AfterMeet team, I'd like to set up multilingual meeting commitment tracking for our team."
  )}`;

  return (
    <div className="relative min-h-screen bg-[#07080D] text-zinc-100">
      <SpatialBackdrop />
      <div className="relative z-10 mx-auto max-w-4xl px-4 py-8">
        <div className="mb-6 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#11131F] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-sky-400/40"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to AfterMeet 3D
          </Link>
          <div className="flex items-center gap-2 font-mono text-xs text-zinc-400">
            <Link href="/pricing" className="hover:text-sky-300">
              Pricing
            </Link>
            <span>·</span>
            <Link href="/admin" className="hover:text-sky-300">
              Admin Security
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
          <div className="glass-panel rounded-2xl p-6 md:col-span-5 space-y-5">
            <div>
              <span className="rounded border border-sky-400/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-sky-300">
                Contact &amp; Onboarding
              </span>
              <h1
                className="mt-2 text-2xl font-bold text-white"
                style={{ fontFamily: "var(--font-space-grotesk)" }}
              >
                Talk to AfterMeet
              </h1>
              <p className="mt-2 text-xs leading-relaxed text-zinc-300">
                Deploy multilingual commitment tracking for Hinglish, Marathish,
                Telgish, Tamilish, Kannadish, and pan-India teams with Firebase
                Firestore persistence and WhatsApp follow-ups.
              </p>
            </div>

            <div className="space-y-3 border-t border-white/10 pt-4 text-xs">
              <a
                href={`mailto:${CONTACT_EMAIL}?subject=AfterMeet%20Onboarding`}
                className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#07080D]/80 p-3 text-zinc-200 hover:border-sky-400/40"
              >
                <Mail className="h-4 w-4 text-sky-400" />
                <div>
                  <div className="font-semibold">Domain Email</div>
                  <div className="font-mono text-[11px] text-sky-300">
                    {CONTACT_EMAIL}
                  </div>
                </div>
              </a>

              <a
                href={whatsappDirectHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-emerald-100 hover:bg-emerald-500/20"
              >
                <MessageCircle className="h-4 w-4 text-emerald-400" />
                <div>
                  <div className="font-semibold">WhatsApp Direct</div>
                  <div className="text-[11px] text-emerald-200/80">
                    Chat on WhatsApp with pre-filled onboarding note
                  </div>
                </div>
              </a>
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#07080D]/60 p-3 text-[11px] text-zinc-400">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                Sanitized, rate-limited, honeypot-protected, and persisted in
                Cloud Firestore (<code>aftermeet_contact_submissions</code>).
              </span>
            </div>
          </div>

          <form
            onSubmit={handleSubmit}
            className="glass-panel space-y-3.5 rounded-2xl p-6 md:col-span-7"
          >
            {/* Invisible honeypot */}
            <input
              type="text"
              name="website"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              tabIndex={-1}
              autoComplete="off"
              className="hidden"
              aria-hidden="true"
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Priya Nair"
                  className="w-full rounded-lg border border-white/10 bg-[#07080D] px-3 py-2 text-xs text-zinc-100 outline-none focus:border-sky-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                  Work Email *
                </label>
                <input
                  type="email"
                  required
                  maxLength={254}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="priya@company.in"
                  className="w-full rounded-lg border border-white/10 bg-[#07080D] px-3 py-2 text-xs text-zinc-100 outline-none focus:border-sky-400"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                  Company / Team
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="FinStack Bengaluru"
                  className="w-full rounded-lg border border-white/10 bg-[#07080D] px-3 py-2 text-xs text-zinc-100 outline-none focus:border-sky-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                  WhatsApp Number
                </label>
                <input
                  type="tel"
                  maxLength={24}
                  value={phoneWhatsapp}
                  onChange={(e) => setPhoneWhatsapp(e.target.value)}
                  placeholder="+919876543210"
                  className="w-full rounded-lg border border-white/10 bg-[#07080D] px-3 py-2 font-mono text-xs text-zinc-100 outline-none focus:border-sky-400"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Primary Team Language
              </label>
              <select
                value={sourceLanguage}
                onChange={(e) => setSourceLanguage(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#07080D] px-3 py-2 font-mono text-xs text-zinc-100 outline-none focus:border-sky-400"
              >
                {INDIC_LANGUAGES.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.shortCode} · {l.label} ({l.nativeLabel})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Message *
              </label>
              <textarea
                required
                minLength={10}
                maxLength={2000}
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us about your team size, meeting cadence, and WhatsApp/Telegram workflow..."
                className="w-full rounded-lg border border-white/10 bg-[#07080D] p-3 text-xs text-zinc-100 outline-none focus:border-sky-400"
              />
            </div>

            {result && (
              <div
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
                  result.ok
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                    : "border-rose-500/40 bg-rose-500/10 text-rose-200"
                }`}
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{result.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 py-2.5 text-xs font-semibold text-zinc-950 font-bold shadow-lg shadow-sky-500/20 hover:brightness-110 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {submitting ? "Submitting..." : "Send Inquiry"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
