import { NextResponse } from "next/server";
import { z } from "zod";
import {
  checkRateLimit,
  extractClientIp,
  hashIpForAudit,
  safeApiErrorMessage,
  sanitizeEmail,
  sanitizePhoneE164,
  sanitizeText,
} from "@/lib/security";
import { getLedgerStore } from "@/lib/store";

const ContactSchema = z.object({
  name: z.string().min(2, "Please enter your name.").max(100),
  email: z.string().email("Please enter a valid work email.").max(254),
  company: z.string().max(120).optional().default(""),
  phoneWhatsapp: z.string().max(24).optional().default(""),
  message: z.string().min(10, "Message must be at least 10 characters.").max(2000),
  sourceLanguage: z.string().max(32).optional().default("auto"),
  website: z.string().max(200).optional().default(""), // Honeypot anti-spam field
});

export async function POST(request: Request) {
  const rate = checkRateLimit(request, "contact-form", 5, 10 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Too many contact submissions. Please retry in ${rate.retryAfterSeconds}s.`,
      },
      { status: 429 }
    );
  }

  try {
    const raw = await request.json();
    const parsed = ContactSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 }
      );
    }

    // Honeypot triggered -> silently return 200 without storing spam
    if (parsed.data.website.trim().length > 0) {
      return NextResponse.json({ ok: true, id: "filtered" });
    }

    const name = sanitizeText(parsed.data.name, 100);
    const email = sanitizeEmail(parsed.data.email);
    const company = sanitizeText(parsed.data.company, 120);
    const phoneWhatsapp = parsed.data.phoneWhatsapp
      ? sanitizePhoneE164(parsed.data.phoneWhatsapp)
      : "";
    const message = sanitizeText(parsed.data.message, 2000);
    const sourceLanguage = sanitizeText(parsed.data.sourceLanguage, 32) || "auto";

    if (name.length < 2 || message.length < 10) {
      return NextResponse.json(
        { error: "Input contained invalid characters or was too short." },
        { status: 400 }
      );
    }

    const store = getLedgerStore();
    const saved = await store.saveContactSubmission({
      name,
      email,
      company,
      phone_whatsapp: phoneWhatsapp,
      message,
      source_language: sourceLanguage,
    });

    await store.appendAuditLog({
      actor: email,
      action: "CONTACT_SUBMITTED",
      resource: "contact_submissions",
      ip_hash: hashIpForAudit(extractClientIp(request)),
      metadata: { id: saved.id, company },
    });

    return NextResponse.json(
      {
        ok: true,
        id: saved.id,
        createdAt: saved.created_at,
        contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || "hello@aftermeet.in",
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: safeApiErrorMessage(err, "Failed to submit contact form.") },
      { status: 500 }
    );
  }
}
