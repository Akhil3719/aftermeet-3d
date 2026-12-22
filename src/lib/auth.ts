import crypto from "crypto";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import {
  getFirebaseAdminAuth,
  getFirebaseFirestore,
  isFirebaseAuthClientConfigured,
} from "@/lib/firebase";
import {
  constantTimeEqual,
  hasValidAdminToken,
  sanitizeEmail,
  sanitizeText,
} from "@/lib/security";

export type UserRole = "admin" | "member" | "viewer";

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  provider: "firebase" | "local";
}

export const SESSION_COOKIE_NAME = "am_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 hours

function getSessionSecret(): string {
  const secret =
    process.env.SESSION_SECRET?.trim() ||
    process.env.ADMIN_RESET_TOKEN?.trim() ||
    process.env.FIREBASE_PRIVATE_KEY?.trim();

  if (secret && secret.length >= 16) return secret;

  if (process.env.NODE_ENV === "production") {
    if (!globalForAuth.__ephemeralSecret) {
      globalForAuth.__ephemeralSecret = crypto.randomBytes(32).toString("hex");
    }
    return globalForAuth.__ephemeralSecret;
  }

  return "aftermeet-local-dev-secret-change-in-prod-32";
}

const globalForAuth = globalThis as unknown as {
  __ephemeralSecret?: string;
};

/**
 * Hashes password using Node built-in `crypto.scryptSync` + 16-byte random salt.
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

/**
 * Constant-time verification against `scrypt$salt$hash`.
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derivedHex = crypto.scryptSync(password, salt, 64).toString("hex");
  return constantTimeEqual(derivedHex, expectedHex);
}

interface SessionPayload {
  sub: string;
  email: string;
  fullName: string;
  role: UserRole;
  provider: "firebase" | "local";
  exp: number;
}

export function signSessionToken(user: SessionUser): string {
  const payload: SessionPayload = {
    sub: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    provider: user.provider,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(
  token: string | undefined
): SessionUser | null {
  if (!token) return null;
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
  if (!constantTimeEqual(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;
    if (!parsed || typeof parsed.exp !== "number") return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return {
      id: parsed.sub,
      email: parsed.email,
      fullName: parsed.fullName,
      role: parsed.role,
      provider: parsed.provider,
    };
  } catch {
    return null;
  }
}

export function getSessionCookieOptions() {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}

export function getSessionFromRequest(
  request: NextRequest | Request
): SessionUser | null {
  const cookieHeader = request.headers.get("cookie") || "";
  const match = cookieHeader.match(
    new RegExp(`(?:^|;\\s*)${SESSION_COOKIE_NAME}=([^;]+)`)
  );
  if (!match) return null;
  return verifySessionToken(decodeURIComponent(match[1]));
}

export async function getServerSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

/**
 * Checks whether request comes from an authenticated Admin session OR valid `ADMIN_RESET_TOKEN`.
 */
export function isAdminAuthorized(request: NextRequest | Request): boolean {
  if (hasValidAdminToken(request)) return true;
  const session = getSessionFromRequest(request);
  return session?.role === "admin";
}

export async function authenticateWithFirebase(
  emailRaw: string,
  password: string
): Promise<{ user: SessionUser | null; error?: string }> {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim();
  const db = getFirebaseFirestore();
  if (!apiKey || !db || !isFirebaseAuthClientConfigured()) {
    return { user: null, error: "Firebase Auth not configured" };
  }

  const email = sanitizeEmail(emailRaw);
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    }
  );

  if (!res.ok) {
    return { user: null, error: "Invalid email or password." };
  }

  const authJson = (await res.json()) as {
    localId?: string;
    email?: string;
    displayName?: string;
  };
  if (!authJson.localId) {
    return { user: null, error: "Invalid email or password." };
  }

  const userDoc = await db
    .collection("aftermeet_users")
    .doc(authJson.localId)
    .get();
  const profile = userDoc.data() as
    | { fullName?: string; role?: UserRole }
    | undefined;

  const role: UserRole =
    profile?.role === "admin" ||
    profile?.role === "member" ||
    profile?.role === "viewer"
      ? profile.role
      : "member";

  return {
    user: {
      id: authJson.localId,
      email: authJson.email ?? email,
      fullName: sanitizeText(
        profile?.fullName || authJson.displayName || email.split("@")[0],
        80
      ),
      role,
      provider: "firebase",
    },
  };
}

export async function registerWithFirebase(
  emailRaw: string,
  password: string,
  fullNameRaw: string
): Promise<{ user: SessionUser | null; error?: string }> {
  const adminAuth = getFirebaseAdminAuth();
  const db = getFirebaseFirestore();
  if (!adminAuth || !db) {
    return { user: null, error: "Firebase Admin SDK not configured." };
  }

  const email = sanitizeEmail(emailRaw);
  const fullName = sanitizeText(fullNameRaw, 80);

  const countSnap = await db.collection("aftermeet_users").count().get();
  const assignedRole: UserRole = countSnap.data().count === 0 ? "admin" : "member";

  try {
    const created = await adminAuth.createUser({
      email,
      password,
      displayName: fullName,
      emailVerified: true,
    });

    await adminAuth.setCustomUserClaims(created.uid, { role: assignedRole });
    await db.collection("aftermeet_users").doc(created.uid).set({
      id: created.uid,
      email,
      fullName,
      role: assignedRole,
      createdAt: new Date().toISOString(),
    });

    return {
      user: {
        id: created.uid,
        email,
        fullName,
        role: assignedRole,
        provider: "firebase",
      },
    };
  } catch (err) {
    return {
      user: null,
      error:
        err instanceof Error ? err.message : "Could not create Firebase user.",
    };
  }
}
