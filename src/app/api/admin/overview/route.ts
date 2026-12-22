import { connection, NextResponse } from "next/server";
import { getSessionFromRequest, isAdminAuthorized } from "@/lib/auth";
import {
  isFirebaseAuthClientConfigured,
  isFirebaseConfigured,
} from "@/lib/firebase";
import {
  checkRateLimit,
  extractClientIp,
  hashIpForAudit,
  isDebugModeEnabled,
} from "@/lib/security";
import { getLedgerStore, getStorageMode } from "@/lib/store";

export async function GET(request: Request) {
  await connection();
  const rate = checkRateLimit(request, "admin-overview", 30, 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Rate limit exceeded. Retry in ${rate.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  const session = getSessionFromRequest(request);
  if (!isAdminAuthorized(request)) {
    return NextResponse.json(
      {
        error: session
          ? "Forbidden: admin role required."
          : "Unauthorized: sign in as admin or supply x-admin-token.",
      },
      { status: session ? 403 : 401 }
    );
  }

  const store = getLedgerStore();
  const [contacts, whatsappReviews, auditLogs] = await Promise.all([
    store.listContactSubmissions(),
    store.listWhatsAppReviews(),
    store.listAuditLogs(),
  ]);

  await store.appendAuditLog({
    actor: session?.email ?? "admin-token",
    action: "ADMIN_OVERVIEW_READ",
    resource: "admin",
    ip_hash: hashIpForAudit(extractClientIp(request)),
    metadata: {},
  });

  return NextResponse.json({
    storageMode: getStorageMode(),
    contacts,
    whatsappReviews,
    auditLogs,
    envStatus: {
      firebaseFirestore: isFirebaseConfigured(),
      firebaseAuth: isFirebaseAuthClientConfigured(),
      geminiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
      sessionSecret: Boolean(process.env.SESSION_SECRET?.trim()),
      adminToken: Boolean(process.env.ADMIN_RESET_TOKEN?.trim()),
      gaAnalytics: Boolean(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim()),
      paymentGateway: Boolean(
        process.env.RAZORPAY_KEY_ID?.trim() ||
          process.env.STRIPE_SECRET_KEY?.trim()
      ),
      debugMode: isDebugModeEnabled(),
      nodeEnv: process.env.NODE_ENV ?? "development",
    },
  });
}
