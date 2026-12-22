import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionFromRequest } from "@/lib/auth";
import {
  checkRateLimit,
  extractClientIp,
  hashIpForAudit,
  safeApiErrorMessage,
  sanitizeEmail,
  sanitizeText,
} from "@/lib/security";
import { getLedgerStore } from "@/lib/store";

const PLAN_PRICING_INR = {
  starter: { name: "Starter Team", monthlyInr: 0, seats: 5 },
  pro: { name: "Pro Multilingual", monthlyInr: 2499, seats: 25 },
  enterprise: { name: "Enterprise India Stack", monthlyInr: 9999, seats: 150 },
} as const;

const CheckoutSchema = z.object({
  planId: z.enum(["starter", "pro", "enterprise"]),
  billingEmail: z.string().email("Valid billing email required.").max(254),
  workspaceName: z.string().min(2).max(80),
});

export async function POST(request: Request) {
  const rate = checkRateLimit(request, "checkout", 10, 10 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Too many checkout requests. Retry in ${rate.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  try {
    const raw = await request.json();
    const parsed = CheckoutSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 }
      );
    }

    const plan = PLAN_PRICING_INR[parsed.data.planId];
    const billingEmail = sanitizeEmail(parsed.data.billingEmail);
    const workspaceName = sanitizeText(parsed.data.workspaceName, 80);
    const session = getSessionFromRequest(request);

    const hasRazorpay = Boolean(
      process.env.RAZORPAY_KEY_ID?.trim() &&
        process.env.RAZORPAY_KEY_SECRET?.trim()
    );
    const hasStripe = Boolean(process.env.STRIPE_SECRET_KEY?.trim());
    const mode = hasRazorpay
      ? "razorpay-ready"
      : hasStripe
        ? "stripe-ready"
        : "sandbox-test";

    const orderRef = `AM-ORD-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

    const store = getLedgerStore();
    await store.appendAuditLog({
      actor: session?.email ?? billingEmail,
      action: "CHECKOUT_SESSION_TESTED",
      resource: parsed.data.planId,
      ip_hash: hashIpForAudit(extractClientIp(request)),
      metadata: { orderRef, amountInr: plan.monthlyInr, mode, workspaceName },
    });

    return NextResponse.json({
      ok: true,
      orderRef,
      mode,
      plan: {
        id: parsed.data.planId,
        ...plan,
      },
      workspaceName,
      billingEmail,
      note:
        mode === "sandbox-test"
          ? "Sandbox test order verified cleanly. Add RAZORPAY_KEY_ID/SECRET or STRIPE_SECRET_KEY in environment variables for live payment capture."
          : `Gateway (${mode}) credentials detected and ready for checkout.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: safeApiErrorMessage(err, "Checkout validation failed.") },
      { status: 500 }
    );
  }
}
