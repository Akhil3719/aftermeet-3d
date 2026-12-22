"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileAudio2,
  Globe2,
  Mic,
  MicOff,
  Play,
  Sparkles,
  UploadCloud,
  Users,
} from "lucide-react";
import {
  MULTILINGUAL_PRESETS,
  SEEDED_MEETINGS,
} from "@/data/seededMeetings";
import {
  INDIC_LANGUAGES,
  detectAllIndicLanguages,
  getLanguageSpec,
  type IndicLanguageId,
} from "@/lib/languages";
import type { Person } from "@/types/vachan";

interface IngestPanelProps {
  onIngest: (payload: {
    transcript: string;
    meetingTitle: string;
    meetingDateIst: string;
    languageHint: IndicLanguageId;
  }) => Promise<void>;
  onUploadMedia: (payload: {
    file: File;
    meetingTitle: string;
    meetingDateIst: string;
    languageHint: IndicLanguageId;
    speakerRolesHint: string;
  }) => Promise<{ transcript?: string } | void>;
  ingesting: boolean;
  ingestedMeetingCount: number;
  openClarificationCount: number;
  hasConfirmedLoop: boolean;
  activeView: "board" | "graph";
  selectedLanguage: IndicLanguageId;
  onChangeLanguage: (lang: IndicLanguageId) => void;
  people: Person[];
  error: string | null;
}

type PresetKey =
  | "M1"
  | "M2"
  | "M3"
  | "MARATHISH"
  | "TELGISH"
  | "TAMILISH"
  | "KANNADISH"
  | "PAN_INDIA"
  | "CUSTOM";

interface BrowserSpeechRecognitionEvent {
  resultIndex?: number;
  results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }>;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const SPEECH_LOCALES = [
  { label: "Indian English (en-IN)", code: "en-IN" },
  { label: "Hindi / Hinglish (hi-IN)", code: "hi-IN" },
  { label: "Marathi / Marathish (mr-IN)", code: "mr-IN" },
  { label: "Telugu / Telgish (te-IN)", code: "te-IN" },
  { label: "Tamil / Tamilish (ta-IN)", code: "ta-IN" },
  { label: "Kannada / Kannadish (kn-IN)", code: "kn-IN" },
  { label: "Bengali / Benglish (bn-IN)", code: "bn-IN" },
  { label: "Gujarati / Gujlish (gu-IN)", code: "gu-IN" },
  { label: "Malayalam / Manglish (ml-IN)", code: "ml-IN" },
  { label: "Punjabi / Punglish (pa-IN)", code: "pa-IN" },
];

export function IngestPanel({
  onIngest,
  onUploadMedia,
  ingesting,
  ingestedMeetingCount,
  openClarificationCount,
  hasConfirmedLoop,
  activeView,
  selectedLanguage,
  onChangeLanguage,
  people,
  error,
}: IngestPanelProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [ingestTab, setIngestTab] = useState<"text" | "media" | "mic">("text");
  const [selectedPreset, setSelectedPreset] = useState<PresetKey>("M1");
  const [meetingTitle, setMeetingTitle] = useState(SEEDED_MEETINGS.M1.title);
  const [meetingDateIst, setMeetingDateIst] = useState(
    SEEDED_MEETINGS.M1.dateIst
  );
  const [transcript, setTranscript] = useState(SEEDED_MEETINGS.M1.transcript);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreviewUrl, setMediaPreviewUrl] = useState<string | null>(null);
  const [lastFullTranscript, setLastFullTranscript] = useState<string | null>(null);
  const [speakerRolesHint, setSpeakerRolesHint] = useState(
    "Aarav=PM, Priya=BE, Rohan=FE, Meera=QA"
  );
  const [speechLocale, setSpeechLocale] = useState("en-IN");
  const [micMode, setMicMode] = useState<"auto" | "gemini-audio">("auto");
  const [micActive, setMicActive] = useState(false);
  const [micEngineLabel, setMicEngineLabel] = useState<string | null>(null);
  const [micSpeaker, setMicSpeaker] = useState("Aarav");
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [interimText, setInterimText] = useState("");
  const [micLevel, setMicLevel] = useState(0);
  const [micElapsedSec, setMicElapsedSec] = useState(0);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const micDesiredRef = useRef(false);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const levelRafRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  const loadSeeded = (key: "M1" | "M2" | "M3") => {
    const preset = SEEDED_MEETINGS[key];
    setSelectedPreset(key);
    setMeetingTitle(preset.title);
    setMeetingDateIst(preset.dateIst);
    setTranscript(preset.transcript);
    onChangeLanguage("hinglish");
    setIngestTab("text");
  };

  const loadMultilingual = (key: keyof typeof MULTILINGUAL_PRESETS) => {
    const preset = MULTILINGUAL_PRESETS[key];
    setSelectedPreset(key);
    setMeetingTitle(preset.title);
    setMeetingDateIst(preset.dateIst);
    setTranscript(preset.transcript);
    onChangeLanguage(preset.languageId);
    setIngestTab("text");
  };

  const detectedLangs = useMemo(
    () => detectAllIndicLanguages(transcript),
    [transcript]
  );

  const cleanupAudioHardware = useCallback(() => {
    if (levelRafRef.current !== null) {
      cancelAnimationFrame(levelRafRef.current);
      levelRafRef.current = null;
    }
    if (timerIntervalRef.current !== null) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    setMicLevel(0);
    setInterimText("");
  }, []);

  const stopLocalMic = useCallback(() => {
    micDesiredRef.current = false;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop race
      }
      recognitionRef.current = null;
    }
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore recorder stop race
      }
    } else {
      cleanupAudioHardware();
    }
    setMicActive(false);
    setMicEngineLabel(null);
  }, [cleanupAudioHardware]);

  useEffect(() => {
    return () => {
      micDesiredRef.current = false;
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore unmount stop error
      }
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore unmount stop error
        }
      }
      cleanupAudioHardware();
    };
  }, [cleanupAudioHardware]);

  const startAudioLevelMeter = useCallback((stream: MediaStream) => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        if (!micDesiredRef.current) return;
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length;
        setMicLevel(Math.min(100, Math.round((avg / 96) * 100)));
        levelRafRef.current = requestAnimationFrame(tick);
      };
      levelRafRef.current = requestAnimationFrame(tick);
    } catch {
      // Non-fatal: AudioContext meter is optional visual feedback
    }
  }, []);

  const handleSelectMediaFile = useCallback((file: File | null) => {
    setMediaPreviewUrl((prevUrl) => {
      if (prevUrl) URL.revokeObjectURL(prevUrl);
      return file ? URL.createObjectURL(file) : null;
    });
    setMediaFile(file);
    setLastFullTranscript(null);
  }, []);

  const startGeminiRecorderFallback = useCallback(
    (stream: MediaStream, reasonNotice?: string) => {
      if (typeof MediaRecorder === "undefined") {
        setMicNotice(
          "Neither SpeechRecognition nor MediaRecorder is supported in this browser."
        );
        micDesiredRef.current = false;
        cleanupAudioHardware();
        setMicActive(false);
        return;
      }

      const preferredTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
      ];
      const mimeType =
        preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";

      recordedChunksRef.current = [];
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const chunks = recordedChunksRef.current;
        recordedChunksRef.current = [];
        mediaRecorderRef.current = null;
        cleanupAudioHardware();

        if (chunks.length === 0) return;
        const resolvedMime =
          recorder.mimeType || mimeType || "audio/webm";
        const ext = resolvedMime.includes("mp4") ? "m4a" : "webm";
        const blob = new Blob(chunks, { type: resolvedMime });
        if (blob.size < 1024) {
          setMicNotice("Recording too short — speak for at least 1–2 seconds.");
          return;
        }
        const recordedFile = new File(
          [blob],
          `live-mic-${Date.now()}.${ext}`,
          { type: resolvedMime }
        );
        handleSelectMediaFile(recordedFile);
        setMicNotice("Transcribing captured mic audio & assigning roles...");
        const res = await onUploadMedia({
          file: recordedFile,
          meetingTitle,
          meetingDateIst,
          languageHint: selectedLanguage,
          speakerRolesHint,
        });
        if (res?.transcript) {
          setTranscript(res.transcript);
          setLastFullTranscript(res.transcript);
          setSelectedPreset("CUSTOM");
          setMicNotice("Mic audio transcribed & roles assigned.");
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(500);
      setMicElapsedSec(0);
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = setInterval(() => {
        setMicElapsedSec((s) => s + 1);
      }, 1000);
      setMicActive(true);
      setMicEngineLabel("Gemini Audio Capture");
      setMicNotice(
        reasonNotice ??
          "Recording mic audio — click Stop Mic to transcribe & assign roles."
      );
    },
    [
      cleanupAudioHardware,
      handleSelectMediaFile,
      meetingDateIst,
      meetingTitle,
      onUploadMedia,
      selectedLanguage,
      speakerRolesHint,
    ]
  );

  const toggleLocalMic = async () => {
    if (micActive) {
      stopLocalMic();
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setMicNotice(
        "Microphone access requires HTTPS or localhost in a modern browser."
      );
      return;
    }

    setMicNotice(null);
    setInterimText("");

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const name = err instanceof Error ? err.name : "";
      if (name === "NotAllowedError" || /permission|denied|not-allowed/i.test(msg)) {
        setMicNotice(
          "Microphone permission denied. Allow microphone access in browser site settings and retry."
        );
      } else if (name === "NotFoundError") {
        setMicNotice("No microphone device detected on this system.");
      } else {
        setMicNotice(`Microphone error: ${msg}`);
      }
      return;
    }

    mediaStreamRef.current = stream;
    micDesiredRef.current = true;
    startAudioLevelMeter(stream);

    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (micMode === "gemini-audio" || !SpeechRec) {
      const notice = !SpeechRec
        ? "Browser SpeechRecognition unavailable — recording audio for Gemini transcription."
        : undefined;
      startGeminiRecorderFallback(stream, notice);
      return;
    }

    const startSpeechInstance = () => {
      if (!micDesiredRef.current) return;
      const rec = new SpeechRec();
      rec.lang = speechLocale;
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (ev) => {
        const startIdx = ev.resultIndex ?? 0;
        let interim = "";
        const finalized: string[] = [];
        for (let i = startIdx; i < ev.results.length; i++) {
          const item = ev.results[i];
          const text = item?.[0]?.transcript?.trim();
          if (!text) continue;
          if (item.isFinal) {
            finalized.push(text);
          } else {
            interim += (interim ? " " : "") + text;
          }
        }
        setInterimText(interim);
        if (finalized.length > 0) {
          const joined = finalized.join(" ");
          setTranscript((prev) =>
            prev ? `${prev}\n${micSpeaker}: ${joined}` : `${micSpeaker}: ${joined}`
          );
          setSelectedPreset("CUSTOM");
        }
      };
      rec.onerror = (ev) => {
        if (ev.error === "no-speech" || ev.error === "aborted") {
          return;
        }
        if (ev.error === "network" || ev.error === "service-not-allowed") {
          recognitionRef.current = null;
          if (mediaStreamRef.current && micDesiredRef.current) {
            startGeminiRecorderFallback(
              mediaStreamRef.current,
              `Browser speech service blocked (${ev.error}) — switched to Gemini Audio Capture.`
            );
          }
          return;
        }
        setMicNotice(`Microphone/STT error: ${ev.error}`);
        stopLocalMic();
      };
      rec.onend = () => {
        if (micDesiredRef.current && recognitionRef.current === rec) {
          setTimeout(() => {
            if (micDesiredRef.current && recognitionRef.current === rec) {
              try {
                startSpeechInstance();
              } catch {
                stopLocalMic();
              }
            }
          }, 150);
        }
      };
      recognitionRef.current = rec;
      rec.start();
    };

    try {
      startSpeechInstance();
      setMicActive(true);
      setMicEngineLabel(`Live STT (${speechLocale})`);
    } catch {
      startGeminiRecorderFallback(
        stream,
        "SpeechRecognition failed to start — switched to Gemini Audio Capture."
      );
    }
  };

  const handleLoadSampleRecording = () => {
    // Generate a valid 1-second 16kHz mono PCM WAV Blob in-browser for zero-crash live demos
    const sampleRate = 16000;
    const numSamples = sampleRate;
    const buf = new ArrayBuffer(44 + numSamples * 2);
    const view = new DataView(buf);
    const writeStr = (off: number, s: string) => {
      for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
    };
    writeStr(0, "RIFF");
    view.setUint32(4, 36 + numSamples * 2, true);
    writeStr(8, "WAVE");
    writeStr(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, "data");
    view.setUint32(40, numSamples * 2, true);
    for (let i = 0; i < numSamples; i++) {
      view.setInt16(44 + i * 2, Math.sin((i / sampleRate) * 440 * 2 * Math.PI) * 3000, true);
    }
    const sampleFile = new File([buf], "sprint-standup-recording.wav", {
      type: "audio/wav",
    });
    handleSelectMediaFile(sampleFile);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ingestTab === "media") {
      if (!mediaFile) return;
      const res = await onUploadMedia({
        file: mediaFile,
        meetingTitle,
        meetingDateIst,
        languageHint: selectedLanguage,
        speakerRolesHint,
      });
      if (res?.transcript) {
        setTranscript(res.transcript);
        setLastFullTranscript(res.transcript);
      }
      return;
    }
    await onIngest({
      transcript,
      meetingTitle,
      meetingDateIst,
      languageHint: selectedLanguage,
    });
  };

  const steps = [
    {
      num: 1,
      title: "Ingest Audio, Video, or Transcript",
      detail: "MP4/MP3 upload, Chrome Meet extension, or 12+ Indic presets",
      done: ingestedMeetingCount > 0,
    },
    {
      num: 2,
      title: "Resolve Ambiguities (1-Tap)",
      detail: "Zero guessing on vague owners or relative dates",
      done: ingestedMeetingCount > 0 && openClarificationCount === 0,
    },
    {
      num: 3,
      title: "Phone Satisfaction Loop",
      detail: "Closes only when the waiting peer confirms unblocked",
      done: hasConfirmedLoop,
    },
    {
      num: 4,
      title: "3D Blast-Radius & Time Travel",
      detail: "Explore 3D dependency graph & WhatsApp follow-ups",
      done: activeView === "graph",
    },
  ];

  return (
    <section className="glass-panel rounded-2xl overflow-hidden">
      <div
        role="button"
        tabIndex={0}
        onClick={() => setCollapsed((c) => !c)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") setCollapsed((c) => !c);
        }}
        className="flex flex-wrap cursor-pointer items-center justify-between gap-2 px-4 py-3"
      >
        <div className="flex items-center gap-2.5">
          <Sparkles className="h-4 w-4 text-sky-400" />
          <h2
            className="text-sm font-semibold text-zinc-100"
            style={{ fontFamily: "var(--font-space-grotesk)" }}
          >
            Multilingual Spatial Command &amp; Recording Ingest
          </h2>
          <span className="whitespace-nowrap rounded border border-white/10 bg-[#07080D] px-2 py-0.5 font-mono text-[11px] text-sky-300">
            {ingestedMeetingCount} ingested
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div
            className="flex flex-wrap items-center gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            {(["M1", "M2", "M3"] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  loadSeeded(key);
                  setCollapsed(false);
                }}
                className={`whitespace-nowrap rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium transition ${
                  selectedPreset === key
                    ? "border-sky-400/60 bg-sky-500/20 text-sky-200"
                    : "border-white/10 bg-[#07080D] text-zinc-400 hover:border-zinc-500 hover:text-zinc-200"
                }`}
              >
                {key}
              </button>
            ))}
          </div>
          {collapsed ? (
            <ChevronDown className="h-4 w-4 text-zinc-400" />
          ) : (
            <ChevronUp className="h-4 w-4 text-zinc-400" />
          )}
        </div>
      </div>

      {!collapsed && (
        <div className="grid grid-cols-1 gap-5 border-t border-white/10 p-4 lg:grid-cols-12">
          {/* Left Column: Canva 3D Spatial Artwork + Roster Roles + 4-Step Tour */}
          <div className="flex flex-col justify-between gap-4 lg:col-span-5">
            <div
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const nx = (e.clientX - rect.left) / rect.width - 0.5;
                const ny = (e.clientY - rect.top) / rect.height - 0.5;
                setTilt({ rx: -ny * 8, ry: nx * 10 });
              }}
              onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
              style={{
                transform: `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
              }}
              className="relative overflow-hidden rounded-xl border border-sky-400/25 bg-[#07080D] transition-transform duration-200 ease-out shadow-[0_16px_40px_-14px_rgba(56,189,248,0.28)]"
            >
              <Image
                src="/canva-hero-3d.jpg"
                alt="AfterMeet 3D Spatial Network (Canva Hero Visual)"
                width={1200}
                height={675}
                priority
                className="h-36 w-full object-cover opacity-85"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#07080D] via-[#07080D]/40 to-transparent" />
              <div className="absolute bottom-3 left-3.5 right-3.5 flex items-end justify-between gap-2">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-md border border-sky-400/30 bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-sky-200 backdrop-blur">
                    PAN-INDIA 3D LEDGER
                  </span>
                  <h3
                    className="mt-1 text-sm font-bold text-white"
                    style={{ fontFamily: "var(--font-space-grotesk)" }}
                  >
                    12+ Indian Languages &amp; Video Upload
                  </h3>
                </div>
                <span className="whitespace-nowrap rounded-lg border border-white/15 bg-black/60 px-2 py-1 font-mono text-[10px] text-emerald-300 backdrop-blur">
                  IST Aware
                </span>
              </div>
            </div>

            {/* Active Assigned Speaker Roles */}
            <div className="rounded-xl border border-white/10 bg-[#0A0C15]/80 p-3">
              <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                <Users className="h-3.5 w-3.5 text-sky-400" />
                Team Roster &amp; Assigned Roles ({people.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {people.map((p) => (
                  <span
                    key={p.name}
                    title={p.responsibility || `${p.name} (${p.role})`}
                    className="rounded-lg border border-sky-400/25 bg-sky-500/10 px-2 py-0.5 font-mono text-[11px] text-zinc-200"
                  >
                    {p.name}{" "}
                    <strong className="text-sky-300">({p.role})</strong>
                  </span>
                ))}
              </div>
            </div>

            {/* 4-Step Guided Tour */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                <span>Guided Walkthrough</span>
                <span className="text-sky-300">
                  {steps.filter((s) => s.done).length}/4 complete
                </span>
              </div>
              {steps.map((step) => (
                <div
                  key={step.num}
                  className={`flex items-center gap-2.5 rounded-xl border px-3 py-1.5 transition ${
                    step.done
                      ? "border-emerald-500/35 bg-emerald-500/10"
                      : "border-white/10 bg-[#0A0C15]/80"
                  }`}
                >
                  <div
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md font-mono text-[10px] font-bold ${
                      step.done
                        ? "bg-emerald-500 text-slate-950"
                        : "border border-sky-400/30 bg-sky-500/15 text-sky-300"
                    }`}
                  >
                    {step.done ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : (
                      step.num
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold text-zinc-100">
                      {step.title}
                    </div>
                    <div className="truncate text-[10px] text-zinc-400">
                      {step.detail}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Column: 3-Mode Ingest (Transcript | Video/Audio Upload | Live Mic Local STT) */}
          <form
            onSubmit={handleSubmit}
            className="flex flex-col justify-between gap-3 lg:col-span-7"
          >
            {/* Input Mode Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl border border-white/10 bg-[#07080D] p-1 font-mono text-[11px]">
                <button
                  type="button"
                  onClick={() => setIngestTab("text")}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    ingestTab === "text"
                      ? "bg-sky-400 text-slate-950 font-semibold"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  Transcript / Presets
                </button>
                <button
                  type="button"
                  onClick={() => setIngestTab("media")}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition ${
                    ingestTab === "media"
                      ? "bg-sky-400 text-slate-950 font-semibold"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <UploadCloud className="h-3 w-3" />
                  Video / Audio File
                </button>
                <button
                  type="button"
                  onClick={() => setIngestTab("mic")}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition ${
                    ingestTab === "mic"
                      ? "bg-sky-400 text-slate-950 font-semibold"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <Mic className="h-3 w-3" />
                  Live Mic (Local STT)
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {detectedLangs.map((langId) => {
                  const spec = getLanguageSpec(langId);
                  return (
                    <span
                      key={langId}
                      className={`whitespace-nowrap rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${spec.colorClass}`}
                    >
                      {spec.shortCode} · {spec.label}
                    </span>
                  );
                })}
              </div>
            </div>

            {ingestTab === "text" && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                  <Globe2 className="h-3.5 w-3.5 text-amber-300" />
                  Sample Presets (Demo Replay)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      "MARATHISH",
                      "TELGISH",
                      "TAMILISH",
                      "KANNADISH",
                      "PAN_INDIA",
                    ] as const
                  ).map((key) => {
                    const preset = MULTILINGUAL_PRESETS[key];
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => loadMultilingual(key)}
                        className={`whitespace-nowrap rounded-lg border px-2.5 py-1 font-mono text-[11px] transition ${
                          selectedPreset === key
                            ? "border-amber-400/60 bg-amber-500/20 text-amber-200 font-semibold"
                            : "border-white/10 bg-[#0A0C15] text-zinc-300 hover:border-amber-400/40 hover:text-white"
                        }`}
                      >
                        {preset.badge}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                  Meeting Title
                </label>
                <input
                  type="text"
                  value={meetingTitle}
                  onChange={(e) => setMeetingTitle(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#07080D] px-3 py-1.5 text-xs text-zinc-100 outline-none focus:border-sky-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                  Meeting Date (IST)
                </label>
                <input
                  type="date"
                  value={meetingDateIst}
                  onChange={(e) => setMeetingDateIst(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#07080D] px-3 py-1.5 font-mono text-xs text-zinc-100 outline-none focus:border-sky-400"
                />
              </div>
            </div>

            {ingestTab === "media" ? (
              <div className="space-y-3 rounded-xl border border-dashed border-sky-400/35 bg-[#07080D]/80 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <FileAudio2 className="mt-0.5 h-5 w-5 shrink-0 text-sky-400" />
                    <div className="space-y-1 text-xs">
                      <div className="font-semibold text-zinc-100">
                        Upload Full Meeting Video or Audio Recording (up to 100 MB)
                      </div>
                      <p className="text-[11px] text-zinc-400">
                        Transcribes the entire MP4, WebM, MOV, MKV, MP3, WAV, or
                        M4A recording, assigns roles to every member, and builds
                        the 3D dependency graph. Safe in Demo Mode too.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleLoadSampleRecording}
                    className="rounded-lg border border-amber-400/40 bg-orange-500/15 px-2.5 py-1 font-mono text-[10px] font-semibold text-amber-200 hover:bg-orange-500/25"
                  >
                    Load Sample Recording
                  </button>
                </div>

                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,video/x-matroska,audio/mpeg,audio/mp3,audio/wav,audio/webm,audio/ogg,audio/mp4,audio/x-m4a"
                  onChange={(e) =>
                    handleSelectMediaFile(e.target.files?.[0] ?? null)
                  }
                  className="block w-full rounded-lg border border-white/10 bg-[#11131F] px-3 py-2 text-xs text-zinc-200 file:mr-3 file:rounded-md file:border-0 file:bg-sky-500/20 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-sky-300"
                />

                {mediaFile && mediaPreviewUrl && (
                  <div className="rounded-lg border border-white/10 bg-[#11131F] p-2.5">
                    <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] text-zinc-400">
                      <span>{mediaFile.name}</span>
                      <span>
                        {(mediaFile.size / (1024 * 1024)).toFixed(2)} MB
                      </span>
                    </div>
                    {mediaFile.type.startsWith("video/") ? (
                      <video
                        src={mediaPreviewUrl}
                        controls
                        className="max-h-40 w-full rounded-lg bg-black"
                      />
                    ) : (
                      <audio
                        src={mediaPreviewUrl}
                        controls
                        className="w-full"
                      />
                    )}
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-[10px] font-mono uppercase text-zinc-400">
                    Optional Speaker Role Hints (auto-assigned if omitted)
                  </label>
                  <input
                    type="text"
                    value={speakerRolesHint}
                    onChange={(e) => setSpeakerRolesHint(e.target.value)}
                    placeholder="Priya=BE, Rohan=FE, Meera=QA, Vikram=DevOps"
                    className="w-full rounded-lg border border-white/10 bg-[#11131F] px-3 py-1.5 font-mono text-xs text-zinc-100 outline-none focus:border-sky-400"
                  />
                </div>

                {lastFullTranscript && (
                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-2.5">
                    <div className="mb-1 font-mono text-[10px] font-semibold uppercase text-emerald-300">
                      Full Meeting Transcript &amp; Extracted Context
                    </div>
                    <pre className="max-h-32 overflow-y-auto whitespace-pre-wrap font-mono text-[11px] text-zinc-200">
                      {lastFullTranscript}
                    </pre>
                  </div>
                )}
              </div>
            ) : (
              <div>
                {ingestTab === "mic" && (
                  <div className="mb-2.5 space-y-2 rounded-xl border border-white/10 bg-[#07080D]/80 p-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label="Live Mic engine mode"
                        value={micMode}
                        disabled={micActive}
                        onChange={(e) =>
                          setMicMode(e.target.value as "auto" | "gemini-audio")
                        }
                        className="rounded-lg border border-white/10 bg-[#11131F] px-2 py-1 font-mono text-[11px] text-zinc-200 outline-none disabled:opacity-50"
                      >
                        <option value="auto">Live STT (Auto-Fallback)</option>
                        <option value="gemini-audio">
                          Record Audio → Gemini AI
                        </option>
                      </select>
                      <select
                        aria-label="Live Mic locale"
                        value={speechLocale}
                        disabled={micActive || micMode === "gemini-audio"}
                        onChange={(e) => setSpeechLocale(e.target.value)}
                        className="rounded-lg border border-white/10 bg-[#11131F] px-2 py-1 font-mono text-[11px] text-zinc-200 outline-none disabled:opacity-50"
                      >
                        {SPEECH_LOCALES.map((loc) => (
                          <option key={loc.code} value={loc.code}>
                            {loc.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={micSpeaker}
                        onChange={(e) => setMicSpeaker(e.target.value)}
                        placeholder="Speaker name"
                        className="w-28 rounded-lg border border-white/10 bg-[#11131F] px-2 py-1 text-xs text-zinc-100 outline-none"
                      />
                      <button
                        type="button"
                        onClick={toggleLocalMic}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition ${
                          micActive
                            ? "bg-rose-500 text-white animate-pulse"
                            : "bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                        }`}
                      >
                        {micActive ? (
                          <>
                            <MicOff className="h-3.5 w-3.5" /> Stop Mic
                            {micEngineLabel?.includes("Gemini")
                              ? ` (${micElapsedSec}s)`
                              : ""}
                          </>
                        ) : (
                          <>
                            <Mic className="h-3.5 w-3.5" />{" "}
                            {micMode === "gemini-audio"
                              ? "Record Mic Audio"
                              : "Start Live Mic"}
                          </>
                        )}
                      </button>
                    </div>

                    {micActive && (
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-[10px] text-emerald-300">
                          {micEngineLabel ?? "Listening"}
                        </span>
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-sky-400 transition-all duration-75"
                            style={{ width: `${Math.max(4, micLevel)}%` }}
                          />
                        </div>
                        <span className="font-mono text-[10px] text-zinc-400">
                          {micLevel}%
                        </span>
                      </div>
                    )}

                    {interimText && (
                      <div className="rounded-lg border border-sky-400/30 bg-sky-500/10 px-2.5 py-1 font-mono text-[11px] text-sky-200">
                        Hearing ({micSpeaker}): {interimText}
                      </div>
                    )}

                    {micNotice && (
                      <div className="text-[11px] text-amber-300">
                        {micNotice}
                      </div>
                    )}
                  </div>
                )}

                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                    Multilingual Transcript (Hinglish, Marathish, Telgish,
                    Tamilish, Kannadish &amp; all Indic)
                  </label>
                  <select
                    aria-label="Transcript language hint"
                    value={selectedLanguage}
                    onChange={(e) =>
                      onChangeLanguage(e.target.value as IndicLanguageId)
                    }
                    className="rounded border border-white/10 bg-[#07080D] px-2 py-0.5 font-mono text-[10px] text-zinc-300 outline-none"
                  >
                    {INDIC_LANGUAGES.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.shortCode} · {l.label} ({l.nativeLabel})
                      </option>
                    ))}
                  </select>
                </div>
                <textarea
                  rows={5}
                  value={transcript}
                  onChange={(e) => {
                    setTranscript(e.target.value);
                    setSelectedPreset("CUSTOM");
                  }}
                  placeholder="Paste Hinglish, Marathish, Telgish, Tamilish, Kannadish, Benglish, Gujlish, Manglish, or native Indic transcript..."
                  className="w-full rounded-xl border border-white/10 bg-[#07080D] p-3 font-mono text-xs leading-relaxed text-zinc-200 outline-none focus:border-sky-400"
                />
              </div>
            )}

            {error && (
              <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {error}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#07080D] px-3 py-1.5">
                <span className="font-mono text-[10px] uppercase text-zinc-400">
                  Indic Stream
                </span>
                <div className="flex h-4 items-end gap-0.5">
                  {[8, 14, 16, 10, 15, 12, 7, 14, 11, 16].map((h, idx) => (
                    <span
                      key={idx}
                      style={{
                        height: `${h}px`,
                        animationDelay: `${idx * 90}ms`,
                      }}
                      className="w-1 rounded-full bg-gradient-to-t from-teal-400 to-amber-400 animate-pulse"
                    />
                  ))}
                </div>
                <span className="font-mono text-[10px] text-sky-300">
                  12+ Dialects
                </span>
              </div>

              <button
                type="submit"
                disabled={
                  ingesting ||
                  (ingestTab === "media" ? !mediaFile : !transcript.trim())
                }
                className="flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2 text-xs font-semibold text-zinc-950 font-bold shadow-lg shadow-sky-500/20 transition hover:brightness-110 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                {ingesting
                  ? ingestTab === "media"
                    ? "Transcribing & Assigning Roles..."
                    : "Extracting..."
                  : ingestTab === "media"
                    ? "Transcribe Recording & Assign Roles"
                    : "Extract & Update 3D Ledger"}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
