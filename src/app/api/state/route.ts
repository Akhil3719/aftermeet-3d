import { connection, NextResponse } from "next/server";
import { getSessionFromRequest, isAdminAuthorized } from "@/lib/auth";
import { computeCriticalPathImpact } from "@/lib/orchestrator";
import {
  checkRateLimit,
  extractClientIp,
  hashIpForAudit,
} from "@/lib/security";
import {
  getLedgerStore,
  getStorageMode,
  isServerlessWithoutPersistence,
} from "@/lib/store";

export async function GET(request: Request) {
  await connection();
  const rate = checkRateLimit(request, "state-read", 120, 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Rate limit exceeded. Retry in ${rate.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  const store = getLedgerStore();
  const state = await store.getState();
  const criticalPathImpact = computeCriticalPathImpact(state);
  const persistenceWarning = isServerlessWithoutPersistence();
  const storageMode = getStorageMode();

  return NextResponse.json({
    state,
    criticalPathImpact,
    persistenceWarning,
    storageMode,
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
    defaultModel: process.env.GEMINI_MODEL_ID?.trim() || "gemini-3.5-flash-lite",
  });
}

export async function DELETE(request: Request) {
  const rate = checkRateLimit(request, "state-reset", 10, 10 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Too many reset requests. Retry in ${rate.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  const session = getSessionFromRequest(request);
  if (!isAdminAuthorized(request)) {
    return NextResponse.json(
      {
        error: session
          ? "Forbidden: admin role required to reset ledger."
          : "Unauthorized: sign in as admin or enter ADMIN_RESET_TOKEN to reset ledger.",
      },
      { status: session ? 403 : 401 }
    );
  }

  const store = getLedgerStore();
  const state = await store.resetAll();
  await store.appendAuditLog({
    actor: session?.email ?? "admin-token",
    action: "LEDGER_RESET",
    resource: "state",
    ip_hash: hashIpForAudit(extractClientIp(request)),
    metadata: {},
  });

  const criticalPathImpact = computeCriticalPathImpact(state);
  const persistenceWarning = isServerlessWithoutPersistence();
  const storageMode = getStorageMode();

  return NextResponse.json({
    state,
    criticalPathImpact,
    persistenceWarning,
    storageMode,
  });
}
