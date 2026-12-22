import { NextResponse } from "next/server";
import { z } from "zod";
import {
  authenticateWithFirebase,
  getSessionCookieOptions,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";
import { isFirebaseAuthClientConfigured } from "@/lib/firebase";
import {
  checkRateLimit,
  extractClientIp,
  hashIpForAudit,
  safeApiErrorMessage,
  sanitizeEmail,
} from "@/lib/security";
import { getLedgerStore } from "@/lib/store";

const LoginSchema = z.object({
  email: z.string().email("Valid email required.").max(254),
  password: z.string().min(1, "Password required.").max(128),
});

export async function POST(request: Request) {
  const rate = checkRateLimit(request, "auth-login", 12, 10 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Too many login attempts. Retry in ${rate.retryAfterSeconds}s.`,
      },
      { status: 429 }
    );
  }

  try {
    const raw = await request.json();
    const parsed = LoginSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 }
      );
    }

    const email = sanitizeEmail(parsed.data.email);
    const password = parsed.data.password;
    const store = getLedgerStore();

    let sessionUser;
    if (isFirebaseAuthClientConfigured()) {
      const authRes = await authenticateWithFirebase(email, password);
      if (!authRes.user) {
        return NextResponse.json(
          { error: "Invalid email or password." },
          { status: 401 }
        );
      }
      sessionUser = authRes.user;
    } else {
      const local = await store.findLocalUserByEmail(email);
      if (!local || !verifyPassword(password, local.passwordHash)) {
        return NextResponse.json(
          { error: "Invalid email or password." },
          { status: 401 }
        );
      }
      sessionUser = {
        id: local.id,
        email: local.email,
        fullName: local.fullName,
        role: local.role,
        provider: "local" as const,
      };
    }

    await store.appendAuditLog({
      actor: sessionUser.email,
      action: "AUTH_LOGIN",
      resource: "auth",
      ip_hash: hashIpForAudit(extractClientIp(request)),
      metadata: { role: sessionUser.role, provider: sessionUser.provider },
    });

    const token = signSessionToken(sessionUser);
    const res = NextResponse.json({ user: sessionUser });
    res.cookies.set({
      ...getSessionCookieOptions(),
      value: token,
    });
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: safeApiErrorMessage(err, "Authentication failed.") },
      { status: 500 }
    );
  }
}
