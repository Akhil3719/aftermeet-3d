import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionFromRequest } from "@/lib/auth";
import { isValidDateIst } from "@/lib/dateResolver";
import {
  extractMeetingCommitments,
  GeminiClientError,
} from "@/lib/gemini";
import type { IndicLanguageId } from "@/lib/languages";
import {
  computeCriticalPathImpact,
  ingestExtraction,
} from "@/lib/orchestrator";
import {
  checkLiveIngestRateLimit,
  checkRateLimit,
  extractClientIp,
  hashIpForAudit,
  MAX_TRANSCRIPT_CHARS,
  safeApiErrorMessage,
  sanitizeMultilineText,
  sanitizeText,
} from "@/lib/security";
import {
  getLedgerStore,
  getStorageMode,
  isServerlessWithoutPersistence,
} from "@/lib/store";

const IngestBodySchema = z.object({
  transcript: z.string().min(1, "Transcript cannot be empty."),
  meetingTitle: z.string().min(1).max(160).default("Team Sync"),
  meetingDateIst: z.string().refine(isValidDateIst, {
    message: "meetingDateIst must be a valid YYYY-MM-DD calendar date.",
  }),
  demoMode: z.boolean().default(true),
  modelOverride: z.string().max(80).optional(),
  languageHint: z.string().max(32).optional(),
});

export async function POST(request: Request) {
  try {
    const rawBody = await request.json();
    const parsed = IngestBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues.map((i) => i.message).join("; "),
        },
        { status: 400 }
      );
    }

    const demoMode = parsed.data.demoMode;
    const meetingTitle = sanitizeText(parsed.data.meetingTitle, 160) || "Team Sync";
    const transcript = sanitizeMultilineText(parsed.data.transcript, MAX_TRANSCRIPT_CHARS + 10);
    const meetingDateIst = parsed.data.meetingDateIst;
    const modelOverride = parsed.data.modelOverride
      ? sanitizeText(parsed.data.modelOverride, 80)
      : undefined;
    const languageHint = parsed.data.languageHint
      ? sanitizeText(parsed.data.languageHint, 32)
      : undefined;

    if (!transcript) {
      return NextResponse.json(
        { error: "Transcript cannot be empty after sanitization." },
        { status: 400 }
      );
    }

    if (transcript.length > MAX_TRANSCRIPT_CHARS) {
      return NextResponse.json(
        {
          error: `Transcript exceeds maximum ${MAX_TRANSCRIPT_CHARS} characters.`,
        },
        { status: 413 }
      );
    }

    if (!demoMode) {
      const rate = checkLiveIngestRateLimit(request);
      if (!rate.allowed) {
        return NextResponse.json(
          {
            error: `Live Gemini rate limit reached (10 ingests / 10 min). Try again in ${rate.retryAfterSeconds}s or switch to Demo Mode.`,
          },
          { status: 429 }
        );
      }
    } else {
      const demoRate = checkRateLimit(request, "demo-ingest", 40, 10 * 60 * 1000);
      if (!demoRate.allowed) {
        return NextResponse.json(
          {
            error: `Too many requests. Try again in ${demoRate.retryAfterSeconds}s.`,
          },
          { status: 429 }
        );
      }
    }

    const store = getLedgerStore();
    const currentState = await store.getState();

    const { extraction, modelUsed } = await extractMeetingCommitments({
      transcript,
      meetingDateIst,
      ledger: currentState,
      demoMode,
      requestModelOverride: modelOverride,
      languageHint: (languageHint as IndicLanguageId | undefined) ?? "auto",
    });

    const { state: nextState, meeting } = ingestExtraction(
      currentState,
      extraction,
      {
        meetingTitle,
        meetingDateIst,
        transcript,
        demoMode,
        languageHint: (languageHint as IndicLanguageId | undefined) ?? "auto",
      }
    );

    await store.setState(nextState);
    const session = getSessionFromRequest(request);
    await store.appendAuditLog({
      actor: session?.email ?? "workspace-user",
      action: "MEETING_INGESTED",
      resource: meeting.id,
      ip_hash: hashIpForAudit(extractClientIp(request)),
      metadata: { demoMode, modelUsed, languages: meeting.languages ?? [] },
    });

    const criticalPathImpact = computeCriticalPathImpact(nextState);

    return NextResponse.json({
      state: nextState,
      meeting,
      modelUsed,
      criticalPathImpact,
      persistenceWarning: isServerlessWithoutPersistence(),
      storageMode: getStorageMode(),
    });
  } catch (err) {
    if (err instanceof GeminiClientError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.status }
      );
    }
    return NextResponse.json(
      {
        error: safeApiErrorMessage(err, "Failed to ingest meeting."),
      },
      { status: 500 }
    );
  }
}
