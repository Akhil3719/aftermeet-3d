import { NextResponse } from "next/server";
import { MULTILINGUAL_PRESETS, SEEDED_MEETINGS } from "@/data/seededMeetings";
import { getSessionFromRequest } from "@/lib/auth";
import { isValidDateIst } from "@/lib/dateResolver";
import {
  extractMediaCommitments,
  extractMeetingCommitments,
  GeminiClientError,
} from "@/lib/gemini";
import type { IndicLanguageId } from "@/lib/languages";
import {
  computeCriticalPathImpact,
  ingestExtraction,
} from "@/lib/orchestrator";
import {
  checkRateLimit,
  extractClientIp,
  hashIpForAudit,
  safeApiErrorMessage,
  sanitizeText,
} from "@/lib/security";
import {
  getLedgerStore,
  getStorageMode,
  isServerlessWithoutPersistence,
} from "@/lib/store";
import type { GeminiExtraction } from "@/types/vachan";

const MAX_MEDIA_BYTES = 100 * 1024 * 1024; // 100 MB (uses Gemini Files API >15 MB)

const ALLOWED_MEDIA_MIME = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-matroska",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/x-m4a",
  "audio/aac",
]);

function parseSpeakerRolesHint(
  hint: string
): Array<{ name: string; role: string; responsibility?: string }> {
  if (!hint.trim()) return [];
  return hint
    .split(/[,;\n]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const m = /^([^:=]+)\s*[:=]\s*(.+)$/.exec(part);
      if (m) {
        return {
          name: m[1].trim(),
          role: m[2].trim().toUpperCase().slice(0, 24),
        };
      }
      return { name: part, role: "TEAM" };
    });
}

function buildDemoRecordingFallback(params: {
  fileName: string;
  sizeBytes: number;
  languageHint: IndicLanguageId;
  speakerRolesHint: string;
}): { extraction: GeminiExtraction; transcript: string; modelUsed: string } {
  const parsedHints = parseSpeakerRolesHint(params.speakerRolesHint);
  const preset =
    params.languageHint === "marathish"
      ? MULTILINGUAL_PRESETS.MARATHISH
      : params.languageHint === "telgish"
        ? MULTILINGUAL_PRESETS.TELGISH
        : params.languageHint === "tamilish"
          ? MULTILINGUAL_PRESETS.TAMILISH
          : params.languageHint === "kannadish"
            ? MULTILINGUAL_PRESETS.KANNADISH
            : params.languageHint === "auto"
              ? MULTILINGUAL_PRESETS.PAN_INDIA
              : SEEDED_MEETINGS.M1;

  const baseRoles = [
    { name: "Aarav", role: "PM", responsibility: "Sprint planning & dependency coordination" },
    { name: "Priya", role: "BE", responsibility: "Backend APIs & webhooks" },
    { name: "Rohan", role: "FE", responsibility: "Checkout UI & client integration" },
    { name: "Meera", role: "QA", responsibility: "Regression, load testing & release sign-off" },
  ];

  const mergedRoles = [...baseRoles];
  for (const h of parsedHints) {
    const idx = mergedRoles.findIndex(
      (r) => r.name.toLowerCase() === h.name.toLowerCase()
    );
    if (idx >= 0) mergedRoles[idx] = { ...mergedRoles[idx], role: h.role };
    else mergedRoles.push({ name: h.name, role: h.role, responsibility: "Assigned from recording" });
  }

  const sizeMb = (params.sizeBytes / (1024 * 1024)).toFixed(2);
  const fullTranscript = `[Recording: ${params.fileName} (${sizeMb} MB) · Demo Safe Replay]\n${preset.transcript}`;

  return {
    extraction: {
      ...preset.extraction,
      full_transcript: fullTranscript,
      speaker_roles: mergedRoles,
    },
    transcript: fullTranscript,
    modelUsed: "demo-recording-replay",
  };
}

export async function POST(request: Request) {
  const rate = checkRateLimit(request, "media-upload", 15, 10 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Media upload rate limit reached. Retry in ${rate.retryAfterSeconds}s.`,
      },
      { status: 429 }
    );
  }

  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please attach a video or audio recording file." },
        { status: 400 }
      );
    }

    if (file.size === 0 || file.size > MAX_MEDIA_BYTES) {
      return NextResponse.json(
        {
          error: `Recording size must be between 1 byte and ${Math.round(MAX_MEDIA_BYTES / (1024 * 1024))} MB.`,
        },
        { status: 413 }
      );
    }

    const mimeType = file.type.split(";")[0].trim().toLowerCase();
    if (!ALLOWED_MEDIA_MIME.has(mimeType)) {
      return NextResponse.json(
        {
          error: `Unsupported media format '${mimeType || "unknown"}'. Allowed: MP4, WebM, MOV, MKV, MP3, WAV, M4A, OGG, AAC.`,
        },
        { status: 415 }
      );
    }

    const rawTitle = String(form.get("meetingTitle") ?? file.name);
    const meetingTitle = sanitizeText(rawTitle, 160) || "Uploaded Recording";
    const meetingDateIst = String(
      form.get("meetingDateIst") ?? new Date().toISOString().slice(0, 10)
    ).trim();

    if (!isValidDateIst(meetingDateIst)) {
      return NextResponse.json(
        { error: "meetingDateIst must be a valid YYYY-MM-DD date." },
        { status: 400 }
      );
    }

    const languageHint = sanitizeText(
      String(form.get("languageHint") ?? "auto"),
      32
    ) as IndicLanguageId;
    const speakerRolesHint = sanitizeText(
      String(form.get("speakerRolesHint") ?? ""),
      300
    );
    const demoMode = String(form.get("demoMode") ?? "false") === "true";

    const store = getLedgerStore();
    const currentState = await store.getState();

    const localWhisperUrl = process.env.LOCAL_WHISPER_URL?.trim();
    const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY?.trim());

    let extraction: GeminiExtraction;
    let transcript = "";
    let modelUsed = "";

    if (!demoMode && hasGeminiKey) {
      const arrayBuf = await file.arrayBuffer();
      const mediaBuffer = Buffer.from(arrayBuf);
      const res = await extractMediaCommitments({
        mediaBuffer,
        fileName: sanitizeText(file.name, 80) || "meeting-recording",
        mimeType,
        meetingDateIst,
        ledger: currentState,
        languageHint,
        speakerRolesHint,
      });
      extraction = res.extraction;
      transcript = res.transcript;
      modelUsed = res.modelUsed;
    } else if (!demoMode && localWhisperUrl) {
      const whisperForm = new FormData();
      whisperForm.append("file", file, file.name);
      const wRes = await fetch(localWhisperUrl, {
        method: "POST",
        body: whisperForm,
      });
      if (!wRes.ok) {
        return NextResponse.json(
          { error: `Local Whisper server returned HTTP ${wRes.status}.` },
          { status: 502 }
        );
      }
      const wJson = (await wRes.json()) as { text?: string };
      transcript = sanitizeText(wJson.text ?? "", 25_000);
      if (!transcript) {
        return NextResponse.json(
          { error: "Local Whisper returned an empty transcript." },
          { status: 422 }
        );
      }
      const res = await extractMeetingCommitments({
        transcript,
        meetingDateIst,
        ledger: currentState,
        demoMode: false,
        languageHint,
      });
      extraction = res.extraction;
      if (!extraction.speaker_roles?.length && speakerRolesHint) {
        extraction.speaker_roles = parseSpeakerRolesHint(speakerRolesHint);
      }
      modelUsed = `local-whisper + ${res.modelUsed}`;
    } else if (demoMode) {
      const fallback = buildDemoRecordingFallback({
        fileName: sanitizeText(file.name, 80) || "demo-meeting.mp4",
        sizeBytes: file.size,
        languageHint,
        speakerRolesHint,
      });
      extraction = fallback.extraction;
      transcript = fallback.transcript;
      modelUsed = fallback.modelUsed;
    } else {
      return NextResponse.json(
        {
          error:
            "Video/audio file transcription requires GEMINI_API_KEY or LOCAL_WHISPER_URL when Demo Mode is off. Turn on Demo Mode for crash-free demo replay or use Live Mic (Local STT).",
        },
        { status: 400 }
      );
    }

    const { state: nextState, meeting } = ingestExtraction(
      currentState,
      extraction,
      {
        meetingTitle,
        meetingDateIst,
        transcript,
        demoMode,
        languageHint,
      }
    );

    await store.setState(nextState);
    const session = getSessionFromRequest(request);
    await store.appendAuditLog({
      actor: session?.email ?? "workspace-user",
      action: "MEDIA_RECORDING_INGESTED",
      resource: meeting.id,
      ip_hash: hashIpForAudit(extractClientIp(request)),
      metadata: {
        fileName: sanitizeText(file.name, 80),
        mimeType,
        sizeBytes: file.size,
        modelUsed,
        assignedRoles: extraction.speaker_roles ?? [],
      },
    });

    const criticalPathImpact = computeCriticalPathImpact(nextState);

    return NextResponse.json({
      state: nextState,
      meeting,
      transcript,
      speakerRoles: extraction.speaker_roles ?? [],
      modelUsed,
      criticalPathImpact,
      persistenceWarning: isServerlessWithoutPersistence(),
      storageMode: getStorageMode(),
    });
  } catch (err) {
    if (err instanceof GeminiClientError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      {
        error: safeApiErrorMessage(err, "Failed to process uploaded recording."),
      },
      { status: 500 }
    );
  }
}
