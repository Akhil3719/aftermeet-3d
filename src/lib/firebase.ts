import { createRequire } from "node:module";
import type { App } from "firebase-admin/app";
import type { Auth } from "firebase-admin/auth";
import type { Firestore } from "firebase-admin/firestore";

const runtimeRequire = createRequire(import.meta.url);

function getFirebaseCredentials(): {
  projectId: string;
  clientEmail?: string;
  privateKey?: string;
} | null {
  const serviceJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (serviceJson) {
    try {
      const parsed = JSON.parse(serviceJson) as {
        project_id?: string;
        client_email?: string;
        private_key?: string;
      };
      if (parsed.project_id && parsed.client_email && parsed.private_key) {
        return {
          projectId: parsed.project_id,
          clientEmail: parsed.client_email,
          privateKey: parsed.private_key.replace(/\\n/g, "\n"),
        };
      }
    } catch {
      // Ignore malformed JSON
    }
  }

  const projectId =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.trim()?.replace(
    /\\n/g,
    "\n"
  );

  if (projectId && clientEmail && privateKey) {
    return { projectId, clientEmail, privateKey };
  }

  return null;
}

export function isFirebaseConfigured(): boolean {
  return getFirebaseCredentials() !== null;
}

export function isFirebaseAuthClientConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() && isFirebaseConfigured()
  );
}

function getFirebaseAdminApp(): App | null {
  const creds = getFirebaseCredentials();
  if (!creds) return null;

  try {
    const appMod = runtimeRequire("firebase-admin/app") as typeof import("firebase-admin/app");
    const existing = appMod.getApps();
    if (existing.length > 0) return existing[0];

    return appMod.initializeApp({
      credential: appMod.cert({
        projectId: creds.projectId,
        clientEmail: creds.clientEmail,
        privateKey: creds.privateKey,
      }),
      projectId: creds.projectId,
    });
  } catch {
    return null;
  }
}

export function getFirebaseFirestore(): Firestore | null {
  const app = getFirebaseAdminApp();
  if (!app) return null;
  try {
    const fsMod = runtimeRequire("firebase-admin/firestore") as typeof import("firebase-admin/firestore");
    return fsMod.getFirestore(app);
  } catch {
    return null;
  }
}

export function getFirebaseAdminAuth(): Auth | null {
  const app = getFirebaseAdminApp();
  if (!app) return null;
  try {
    const authMod = runtimeRequire("firebase-admin/auth") as typeof import("firebase-admin/auth");
    return authMod.getAuth(app);
  } catch {
    return null;
  }
}
