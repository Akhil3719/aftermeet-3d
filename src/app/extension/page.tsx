import React from "react";
import Link from "next/link";
import { ArrowLeft, Cpu, Mic, Puzzle, UploadCloud } from "lucide-react";
import { SpatialBackdrop } from "@/components/SpatialBackdrop";

export default function ExtensionPage() {
  return (
    <div className="relative min-h-screen bg-[#07080D] text-zinc-100">
      <SpatialBackdrop />
      <div className="relative z-10 mx-auto max-w-4xl px-4 py-8 space-y-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#11131F] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-sky-400/40"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to AfterMeet 3D
        </Link>

        <div className="glass-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <Puzzle className="h-5 w-5 text-sky-400" />
            <h1
              className="text-2xl font-bold text-white"
              style={{ fontFamily: "var(--font-space-grotesk)" }}
            >
              AfterMeet Chrome Extension (Manifest V3)
            </h1>
          </div>
          <p className="text-xs leading-relaxed text-zinc-300">
            The extension lives in the <code>chrome-extension/</code> folder of
            this project. It works live across{" "}
            <strong>
              Google Meet, Cisco Webex, Zoom Web, Microsoft Teams, Jitsi Meet,
              Zoho Meeting, Slack Huddles, and Discord
            </strong>
            —capturing live captions, recording tab audio, transcribing full
            recordings, and assigning employee roles directly into your
            AfterMeet 3D ledger.
          </p>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3 pt-2">
            <div className="rounded-xl border border-white/10 bg-[#07080D]/80 p-4 text-xs space-y-1.5">
              <div className="font-mono text-[11px] font-bold text-sky-300">
                Step 1 · Open Extensions
              </div>
              <p className="text-zinc-300">
                Open <code>chrome://extensions</code> in Google Chrome and
                enable <strong>Developer mode</strong> in the top-right corner.
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#07080D]/80 p-4 text-xs space-y-1.5">
              <div className="font-mono text-[11px] font-bold text-sky-300">
                Step 2 · Load Unpacked
              </div>
              <p className="text-zinc-300">
                Click <strong>Load unpacked</strong> and select the{" "}
                <code>chrome-extension</code> folder inside your project.
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#07080D]/80 p-4 text-xs space-y-1.5">
              <div className="font-mono text-[11px] font-bold text-sky-300">
                Step 3 · Capture &amp; Sync
              </div>
              <p className="text-zinc-300">
                Point Backend URL to <code>http://localhost:3000</code> (or your
                live URL), turn on Captions (CC) in Meet/Zoom/Teams, and click{" "}
                <strong>Grab Meet/Zoom Captions</strong>.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="glass-panel rounded-2xl p-4 space-y-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-zinc-100">
              <UploadCloud className="h-4 w-4 text-sky-400" />
              Video / Audio Upload
            </div>
            <p className="text-zinc-400">
              With <code>GEMINI_API_KEY</code> set, Gemini Flash transcribes
              MP4/WebM/MP3/WAV/M4A directly, identifies speakers, and assigns
              roles (<code>PM</code>, <code>BE</code>, <code>FE</code>,{" "}
              <code>QA</code>) automatically.
            </p>
          </div>
          <div className="glass-panel rounded-2xl p-4 space-y-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-zinc-100">
              <Cpu className="h-4 w-4 text-amber-400" />
              Local Offline Whisper Option
            </div>
            <p className="text-zinc-400">
              To transcribe video/audio files 100% locally without a cloud key,
              run a local Whisper HTTP endpoint and set{" "}
              <code>LOCAL_WHISPER_URL</code> in <code>.env</code>.
            </p>
          </div>
          <div className="glass-panel rounded-2xl p-4 space-y-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-zinc-100">
              <Mic className="h-4 w-4 text-emerald-400" />
              Zero-API Browser Mic STT
            </div>
            <p className="text-zinc-400">
              Use the <strong>Live Mic (Local STT)</strong> tab or Google Meet
              live captions inside Chrome with zero external API keys needed for
              speech capture.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
