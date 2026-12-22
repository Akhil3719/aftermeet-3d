"use client";

import React, { useState } from "react";
import { Lock, LogIn, ShieldCheck, UserPlus, X } from "lucide-react";

export interface ClientAuthUser {
  id: string;
  email: string;
  fullName: string;
  role: "admin" | "member" | "viewer";
  provider: "firebase" | "local";
}

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (user: ClientAuthUser) => void;
}

export function AuthModal({ open, onClose, onAuthenticated }: AuthModalProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const endpoint =
        mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login" ? { email, password } : { fullName, email, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Authentication failed.");
        return;
      }
      onAuthenticated(data.user);
      onClose();
    } catch {
      setError("Network error during authentication.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="glass-panel w-full max-w-md rounded-2xl p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-bold text-zinc-100">
              {mode === "login"
                ? "Sign In to AfterMeet"
                : "Create Workspace Account"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 flex rounded-xl border border-white/10 bg-[#07080D] p-1 text-xs">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
            }}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 font-medium transition ${
              mode === "login"
                ? "bg-sky-400 text-slate-950 font-semibold"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <LogIn className="h-3.5 w-3.5" />
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setError(null);
            }}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 font-medium transition ${
              mode === "register"
                ? "bg-sky-400 text-slate-950 font-semibold"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          {mode === "register" && (
            <div>
              <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Full Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Aarav Sharma"
                className="w-full rounded-lg border border-white/10 bg-[#07080D] px-3 py-2 text-xs text-zinc-100 outline-none focus:border-sky-400"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              Work Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.in"
              className="w-full rounded-lg border border-white/10 bg-[#07080D] px-3 py-2 text-xs text-zinc-100 outline-none focus:border-sky-400"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              Password
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min 8 chars, include a number"
              className="w-full rounded-lg border border-white/10 bg-[#07080D] px-3 py-2 text-xs text-zinc-100 outline-none focus:border-sky-400"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-amber-300 disabled:opacity-50"
          >
            <Lock className="h-3.5 w-3.5" />
            {busy
              ? "Securing session..."
              : mode === "login"
                ? "Sign In"
                : "Create Account"}
          </button>

          <p className="text-center text-[10px] text-zinc-400">
            First registered user receives <strong className="text-sky-300">admin</strong> role;
            subsequent users receive <strong className="text-zinc-200">member</strong> access.
          </p>
        </form>
      </div>
    </div>
  );
}
