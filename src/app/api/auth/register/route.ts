import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getSessionCookieOptions,
  hashPassword,
  registerWithFirebase,
  signSessionToken,
  type UserRole,
} from "@/lib/auth";
import { isFirebaseAuthClientConfigured } from "@/lib/firebase";
import {
  checkRateLimit,
  extractClientIp,
  hashIpForAudit,
  safeApiErrorMessage,
  sanitizeEmail,
  sanitizeText,
} from "@/lib/security";
import { getLedgerStore } from "@/lib/store";

const RegisterSchema = z.object({
  fullName: z.string().min(2, "Full name must be at least 2 characters.").max(80),
  email: z.string().email("Enter a valid email address.").max(254),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128)
    .regex(/[A-Za-z]/, "Password must include at least one letter.")
    .regex(/[0-9]/, "Password must include at least one number."),
});

export async function POST(request: Request) {
  const rate = checkRateLimit(request, "auth-register", 10, 10 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Too many registration attempts. Retry in ${rate.retryAfterSeconds}s.`,
      },
      { status: 429 }
    );
  }

  try {
    const raw = await request.json();
    const parsed = RegisterSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 }
      );
    }

    const fullName = sanitizeText(parsed.data.fullName, 80);
    const email = sanitizeEmail(parsed.data.email);
    const password = parsed.data.password;
    const store = getLedgerStore();

    let sessionUser;
    if (isFirebaseAuthClientConfigured()) {
      const reg = await registerWithFirebase(email, password, fullName);
      if (!reg.user) {
        return NextResponse.json(
          { error: reg.error ?? "Registration failed." },
          { status: 400 }
        );
      }
      sessionUser = reg.user;
    } else {
      const existing = await store.findLocalUserByEmail(email);
      if (existing) {
        return NextResponse.json(
          { error: "An account with this email already exists." },
          { status: 409 }
        );
      }
      const userCount = await store.countLocalUsers();
      const role: UserRole = userCount === 0 ? "admin" : "member";
      const created = await store.createLocalUser({
        email,
        fullName,
        role,
        passwordHash: hashPassword(password),
      });
      sessionUser = {
        id: created.id,
        email: created.email,
        fullName: created.fullName,
        role: created.role,
        provider: "local" as const,
      };
    }

    await store.appendAuditLog({
      actor: sessionUser.email,
      action: "AUTH_REGISTER",
      resource: "auth",
      ip_hash: hashIpForAudit(extractClientIp(request)),
      metadata: { role: sessionUser.role, provider: sessionUser.provider },
    });

    const token = signSessionToken(sessionUser);
    const res = NextResponse.json({ user: sessionUser }, { status: 201 });
    res.cookies.set({
      ...getSessionCookieOptions(),
      value: token,
    });
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: safeApiErrorMessage(err, "Registration failed.") },
      { status: 500 }
    );
  }
}
