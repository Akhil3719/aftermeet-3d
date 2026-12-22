import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionFromRequest } from "@/lib/auth";
import { applyTaskAction, computeCriticalPathImpact } from "@/lib/orchestrator";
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

const TaskActionBodySchema = z.object({
  action: z.enum([
    "accept",
    "not_mine",
    "counter_24h",
    "counter_ok",
    "counter_sooner",
    "block",
    "unblock",
    "declare_done",
    "confirm_unblocked",
    "confirm_on_behalf",
    "reopen",
    "confirm_edge",
  ]),
  actor: z.string().max(80).optional(),
  reason: z.enum(["creds", "bug", "scope"]).optional(),
  note: z.string().max(400).optional(),
  parentId: z.string().max(32).optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const rate = checkRateLimit(request, "task-action", 60, 60 * 1000);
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
    const parsed = TaskActionBodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 }
      );
    }

    const sanitizedPayload = {
      action: parsed.data.action,
      actor: parsed.data.actor ? sanitizeText(parsed.data.actor, 80) : undefined,
      reason: parsed.data.reason,
      note: parsed.data.note ? sanitizeText(parsed.data.note, 400) : undefined,
      parentId: parsed.data.parentId
        ? sanitizeText(parsed.data.parentId, 32)
        : undefined,
    };

    const store = getLedgerStore();
    const currentState = await store.getState();
    const exists = currentState.tasks.some((t) => t.id === cleanId);
    if (!exists) {
      return NextResponse.json(
        { error: `Task '${cleanId}' not found.` },
        { status: 404 }
      );
    }

    const nextState = applyTaskAction(currentState, cleanId, sanitizedPayload);
    await store.setState(nextState);

    const session = getSessionFromRequest(request);
    await store.appendAuditLog({
      actor: session?.email ?? sanitizedPayload.actor ?? "workspace-user",
      action: `TASK_${sanitizedPayload.action.toUpperCase()}`,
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
      { error: safeApiErrorMessage(err, "Failed to apply action.") },
      { status: 500 }
    );
  }
}
