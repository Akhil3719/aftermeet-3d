import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionFromRequest } from "@/lib/auth";
import { isValidDateIst } from "@/lib/dateResolver";
import {
  computeCriticalPathImpact,
  resolveClarification,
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

const ResolveBodySchema = z.object({
  owner: z.string().max(80).optional(),
  dateIst: z
    .string()
    .refine(isValidDateIst, { message: "Invalid YYYY-MM-DD dateIst." })
    .optional(),
  decisionAction: z.enum(["reopen", "keep"]).optional(),
  acceptLowConfidence: z.boolean().optional(),
  discard: z.boolean().optional(),
  removeDependencyParentId: z.string().max(32).optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const rate = checkRateLimit(request, "clarification-resolve", 60, 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Rate limit exceeded. Retry in ${rate.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  const { id } = await params;
  const cleanId = sanitizeText(id, 32);

  try {
    const raw = await request.json();
    const parsed = ResolveBodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 }
      );
    }

    const sanitizedPayload = {
      ...parsed.data,
      owner: parsed.data.owner ? sanitizeText(parsed.data.owner, 80) : undefined,
      removeDependencyParentId: parsed.data.removeDependencyParentId
        ? sanitizeText(parsed.data.removeDependencyParentId, 32)
        : undefined,
    };

    const store = getLedgerStore();
    const currentState = await store.getState();
    const exists = currentState.clarifications.some((c) => c.id === cleanId);
    if (!exists) {
      return NextResponse.json(
        { error: `Clarification '${cleanId}' not found.` },
        { status: 404 }
      );
    }

    const nextState = resolveClarification(
      currentState,
      cleanId,
      sanitizedPayload
    );
    await store.setState(nextState);

    const session = getSessionFromRequest(request);
    await store.appendAuditLog({
      actor: session?.email ?? "workspace-user",
      action: "CLARIFICATION_RESOLVED",
      resource: cleanId,
      ip_hash: hashIpForAudit(extractClientIp(request)),
      metadata: {},
    });

    const criticalPathImpact = computeCriticalPathImpact(nextState);

    return NextResponse.json({
      state: nextState,
      criticalPathImpact,
      persistenceWarning: isServerlessWithoutPersistence(),
      storageMode: getStorageMode(),
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: safeApiErrorMessage(err, "Failed to resolve clarification."),
      },
      { status: 500 }
    );
  }
}
