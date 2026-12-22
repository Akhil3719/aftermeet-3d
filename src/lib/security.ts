import crypto from "crypto";
import type { NextRequest } from "next/server";

export const MAX_TRANSCRIPT_CHARS = 25_000;

const globalForRateLimit = globalThis as unknown as {
  __aftermeetRateLimitBuckets?: Map<string, number[]>;
};

function getRateMap(): Map<string, number[]> {
  if (!globalForRateLimit.__aftermeetRateLimitBuckets) {
    globalForRateLimit.__aftermeetRateLimitBuckets = new Map<string, number[]>();
  }
  return globalForRateLimit.__aftermeetRateLimitBuckets;
}

export function extractClientIp(request: NextRequest | Request): string {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  const netlifyIp = request.headers.get("x-nf-client-connection-ip")?.trim();
  if (netlifyIp) return netlifyIp;
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp || "127.0.0.1";
}

export function hashIpForAudit(ip: string): string {
  return crypto
    .createHash("sha256")
    .update(`aftermeet-ip:${ip}`)
    .digest("hex")
    .slice(0, 16);
}

/**
 * Constant-time string comparison to prevent timing side-channels on tokens/hashes.
 */
export function constantTimeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Checks `x-admin-token` against `ADMIN_RESET_TOKEN`.
 * Returns false if `ADMIN_RESET_TOKEN` is unset (never open by default!).
 */
export function hasValidAdminToken(request: NextRequest | Request): boolean {
  const expected = process.env.ADMIN_RESET_TOKEN?.trim();
  if (!expected || expected.length < 8) return false;
  const provided = request.headers.get("x-admin-token")?.trim();
  if (!provided) return false;
  return constantTimeEqual(provided, expected);
}

/**
 * Sliding-window IP + route bucket rate limiter.
 */
export function checkRateLimit(
  request: NextRequest | Request,
  bucket: string,
  maxCalls: number,
  windowMs: number
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const ip = extractClientIp(request);
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const map = getRateMap();
  const timestamps = (map.get(key) ?? []).filter((ts) => now - ts < windowMs);

  if (timestamps.length >= maxCalls) {
    const oldest = timestamps[0];
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((windowMs - (now - oldest)) / 1000)
    );
    map.set(key, timestamps);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  timestamps.push(now);
  map.set(key, timestamps);
  return {
    allowed: true,
    remaining: Math.max(0, maxCalls - timestamps.length),
    retryAfterSeconds: 0,
  };
}

export function checkLiveIngestRateLimit(request: NextRequest | Request) {
  return checkRateLimit(request, "live-ingest", 10, 10 * 60 * 1000);
}

/**
 * Strips null bytes, control chars, script/HTML tags, and dangerous URI schemes to prevent XSS.
 */
export function sanitizeText(input: string, maxLength = 2000): string {
  return input
    .replace(/\u0000/g, "")
    .replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<\/?[^>]+(>|$)/g, "")
    .replace(/(?:javascript|vbscript|data):/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

/**
 * Preserves newlines for multi-line transcripts while stripping XSS/script vectors.
 */
export function sanitizeMultilineText(input: string, maxLength = 25_000): string {
  return input
    .replace(/\u0000/g, "")
    .replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<\/?[^>]+(>|$)/g, "")
    .replace(/(?:javascript|vbscript):/gi, "")
    .trim()
    .slice(0, maxLength);
}

export function sanitizeEmail(input: string): string {
  return sanitizeText(input, 254).toLowerCase();
}

export function sanitizePhoneE164(input: string): string {
  const digits = input.replace(/[^\d]/g, "");
  if (digits.length === 10) return `91${digits}`; // Default India country code if 10 digits
  return digits.slice(0, 15);
}

export function isDebugModeEnabled(): boolean {
  return process.env.NODE_ENV !== "production" && process.env.AFTERMEET_DEBUG === "1";
}

export function safeApiErrorMessage(err: unknown, fallback: string): string {
  if (process.env.NODE_ENV === "production") {
    return fallback;
  }
  return err instanceof Error ? err.message : fallback;
}
