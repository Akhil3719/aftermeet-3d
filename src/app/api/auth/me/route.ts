import { connection, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { isFirebaseAuthClientConfigured } from "@/lib/firebase";

export async function GET(request: Request) {
  await connection();
  const user = getSessionFromRequest(request);
  return NextResponse.json({
    user,
    authProvider: isFirebaseAuthClientConfigured() ? "firebase" : "local-scrypt",
  });
}
