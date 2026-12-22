import { connection, NextResponse } from "next/server";
import { getSessionFromRequest, isAdminAuthorized } from "@/lib/auth";
import {
  checkRateLimit,
  extractClientIp,
  hashIpForAudit,
} from "@/lib/security";
import { getLedgerStore, getStorageMode } from "@/lib/store";

export async function GET(request: Request) {
  await connection();
  const rate = checkRateLimit(request, "admin-backup", 10, 10 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Rate limit exceeded. Retry in ${rate.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  const session = getSessionFromRequest(request);
  if (!isAdminAuthorized(request)) {
    return NextResponse.json(
      { error: session ? "Forbidden: admin role required." : "Unauthorized." },
      { status: session ? 403 : 401 }
    );
  }

  const store = getLedgerStore();
  const [ledger, contacts, whatsappReviews] = await Promise.all([
    store.getState(),
    store.listContactSubmissions(),
    store.listWhatsAppReviews(),
  ]);

  await store.appendAuditLog({
    actor: session?.email ?? "admin-token",
    action: "ADMIN_BACKUP_EXPORT",
    resource: "backup",
    ip_hash: hashIpForAudit(extractClientIp(request)),
    metadata: { tasks: ledger.tasks.length, contacts: contacts.length },
  });

  const payload = {
    exportedAt: new Date().toISOString(),
    storageMode: getStorageMode(),
    ledger,
    contacts,
    whatsappReviews,
  };

  const dateTag = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="aftermeet-backup-${dateTag}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
