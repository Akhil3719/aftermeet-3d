import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionFromRequest } from "@/lib/auth";
import {
  checkRateLimit,
  extractClientIp,
  hashIpForAudit,
  safeApiErrorMessage,
  sanitizePhoneE164,
  sanitizeText,
} from "@/lib/security";
import { getLedgerStore } from "@/lib/store";

const WhatsAppReviewSchema = z.object({
  taskId: z.string().min(1).max(32),
  recipient: z.string().min(1).max(80),
  phone: z.string().min(7, "Enter a valid WhatsApp phone number.").max(24),
  language: z.string().max(32).optional().default("hinglish"),
  stage: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional().default(1),
  message: z.string().min(3, "Message cannot be empty.").max(1000),
  action: z.enum(["approve_and_send", "save_review"]).optional().default("approve_and_send"),
});

export async function GET(request: Request) {
  await connection();
  const rate = checkRateLimit(request, "whatsapp-list", 30, 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Rate limit exceeded. Retry in ${rate.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  const store = getLedgerStore();
  const reviews = await store.listWhatsAppReviews();
  return NextResponse.json({ reviews: reviews.slice(0, 25) });
}

export async function POST(request: Request) {
  const rate = checkRateLimit(request, "whatsapp-dispatch", 20, 10 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `WhatsApp rate limit reached. Retry in ${rate.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  try {
    const raw = await request.json();
    const parsed = WhatsAppReviewSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 }
      );
    }

    const phoneE164 = sanitizePhoneE164(parsed.data.phone);
    if (phoneE164.length < 10) {
      return NextResponse.json(
        { error: "Phone number must contain at least 10 digits." },
        { status: 400 }
      );
    }

    const cleanMessage = sanitizeText(parsed.data.message, 1000);
    const cleanRecipient = sanitizeText(parsed.data.recipient, 80);
    const cleanTaskId = sanitizeText(parsed.data.taskId, 32);
    const cleanLanguage = sanitizeText(parsed.data.language, 32) || "hinglish";
    const session = getSessionFromRequest(request);

    const store = getLedgerStore();
    const review = await store.saveWhatsAppReview({
      task_id: cleanTaskId,
      recipient: cleanRecipient,
      phone_e164: phoneE164,
      language: cleanLanguage,
      stage: parsed.data.stage,
      message: cleanMessage,
      status: parsed.data.action === "approve_and_send" ? "sent" : "approved",
      reviewed_by: session?.email ?? "Workspace Host",
    });

    await store.appendAuditLog({
      actor: session?.email ?? "Workspace Host",
      action: "WHATSAPP_REVIEW_LOGGED",
      resource: cleanTaskId,
      ip_hash: hashIpForAudit(extractClientIp(request)),
      metadata: { status: review.status, language: cleanLanguage },
    });

    const waUrl = `https://wa.me/${phoneE164}?text=${encodeURIComponent(cleanMessage)}`;
    return NextResponse.json({ ok: true, review, waUrl }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: safeApiErrorMessage(err, "Failed to prepare WhatsApp message.") },
      { status: 500 }
    );
  }
}
