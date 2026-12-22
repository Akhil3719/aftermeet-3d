# AfterMeet 3D — Project Progress & Handoff Guide

**Workspace:** `c:\Users\Akhil Goud\OneDrive\Desktop\intellihack`  
**Stack:** Next.js `16.4.6` (App Router + Turbopack + `src/proxy.ts`), React 19, Three.js (`BlastRadius3D`), `@xyflow/react` (`2D DAG`), Tailwind CSS v4, Zod, Vitest, Firebase Admin (`firebase-admin` + Cloud Firestore + Identity Toolkit REST), Google Gemini API, Manifest V3 Chrome Extension.  
**Last Updated:** 2026-11-30

---

## 1. Completed Work

### A. Core 3D Multilingual Commitment Engine & UI
- **3D & 2D Spatial Workspace:** [BlastRadius3D.tsx](src/components/BlastRadius3D.tsx) (Three.js orbital graph + blast-radius pulse + time-travel projection) and [BlastRadiusGraph.tsx](src/components/BlastRadiusGraph.tsx) (React Flow 2D DAG).
- **Zero-AI-Purple Bespoke Palette:** Replaced all purple/indigo/violet gradients across the WebGL shader ([SpatialBackdrop.tsx](src/components/SpatialBackdrop.tsx)), 3D scene, UI components, secondary pages, and Chrome Extension with an **Obsidian + Warm Amber / Copper / Teal** visual system.
- **12+ Indian Code-Mixed Languages:** Supports Hinglish, Marathish, Telgish, Tamilish, Kannadish, Benglish, Gujlish, Manglish, Punglish, Odlish, Assamish, Urdlish, and English ([src/lib/languages.ts](src/lib/languages.ts), [src/lib/dateResolver.ts](src/lib/dateResolver.ts)).
- **Multimodal Video/Audio Upload & Role Assignment:** `/api/meetings/upload` supports MP4/WebM/MP3/WAV/M4A up to 100 MB locally (Gemini `inlineData` `<=15 MB` + Gemini Files API `>15 MB`, `LOCAL_WHISPER_URL` offline option, plus `demoMode` safe replay) and populates `speaker_roles` + `people` ([src/lib/gemini.ts](src/lib/gemini.ts), [src/lib/orchestrator.ts](src/lib/orchestrator.ts)).
- **Live Microphone Fix & Dual-Engine Capture:**
  - Fixed `Permissions-Policy` in [src/proxy.ts](src/proxy.ts) from `microphone=()` to `camera=(), microphone=(self), geolocation=()`.
  - Upgraded [IngestPanel.tsx](src/components/IngestPanel.tsx) with `getUserMedia` check, live WebAudio `AnalyserNode` volume meter, `interimResults = true`, continuous auto-restart, and automatic `MediaRecorder` → Gemini Audio Capture fallback when browser `SpeechRecognition` is blocked (`network` / `service-not-allowed`) or unsupported.
- **Secondary Pages:** `/contact` (form + `wa.me` button), `/pricing` (INR tiers + `/api/checkout/session` test/Razorpay/Stripe check), `/extension` (Chrome Extension guide + download bundle), `/admin` (protected dashboard, contact submissions, WhatsApp queue, audit trail, JSON backup), `/sitemap.xml`, `/robots.txt`.

### B. Backend Migration (Supabase → Firebase) & Security
- **Removed Supabase:** Uninstalled `@supabase/supabase-js` & `@supabase/ssr`; deleted `src/lib/supabase.ts` and `supabase/`.
- **Firebase Integration:**
  - [src/lib/firebase.ts](src/lib/firebase.ts): Firebase Admin SDK (`getFirebaseFirestore`, `getFirebaseAdminAuth`, `isFirebaseConfigured`, `isFirebaseAuthClientConfigured`).
  - [src/lib/store.ts](src/lib/store.ts): `FirestoreLedgerStore` with `450`-write batch chunking (`aftermeet_ledgers`, `aftermeet_tasks`, `aftermeet_decisions`, `aftermeet_clarifications`, `aftermeet_meetings`, `aftermeet_contact_submissions`, `aftermeet_whatsapp_reviews`, `aftermeet_audit_logs`, `aftermeet_users`), with automatic `DiskLedgerStore` (local) / `MemoryLedgerStore` (serverless) fallback when Firebase env vars are empty.
  - [src/lib/auth.ts](src/lib/auth.ts): Firebase Identity Toolkit REST + Admin user creation with `scrypt` local fallback and HMAC-SHA256 `HttpOnly` session cookies (`am_session`).
  - [firestore.rules](firestore.rules) + [firebase.json](firebase.json): Hardened RBAC + schema/type/size validation + immutable field guards + default deny.
- **Gemini Model Fix:** Updated default from deprecated `gemini-2.5-flash` (404 for new keys) to `gemini-3.5-flash-lite` with fallback chain (`gemini-3.5-flash-lite` → `gemini-3.1-flash-lite` → `gemini-flash-lite-latest` → `gemini-3.8-flash` → `gemini-3.5-flash`) and `-tts`/`-image`/`omni-` model filtering.
- **Security Audit:** `npm audit` = `0 vulnerabilities`; `src/proxy.ts` enforces CORS allowlist (with Chrome Extension support), HSTS, CSP (`media-src 'self' blob:`), `X-Frame-Options: DENY`, `nosniff`, and `Permissions-Policy: camera=(), microphone=(self), geolocation=()`.

### C. Chrome Extension (`chrome-extension/`)
- Manifest V3 extension supporting **Google Meet, Cisco Webex, Zoom, Microsoft Teams, Jitsi, Zoho Meeting, Slack, and Discord** (live DOM caption capture + `tabCapture` audio recording + upload + live sync).
- Updated [chrome-extension/manifest.json](chrome-extension/manifest.json) permissions (`activeTab`, `scripting`, `storage`, `tabCapture`, `tabs`) and host permissions (`http://localhost:3000/*`, `https://*.vercel.app/*`, `https://*.netlify.app/*` / configured URLs).
- Packaged ready-to-download archive at [public/aftermeet-chrome-extension.zip](public/aftermeet-chrome-extension.zip).

---

## 2. Verification Status (Latest Run)
- `node ./node_modules/vitest/vitest.mjs run`: **30/30 passed** (`src/lib/orchestrator.test.ts`).
- `node ./node_modules/eslint/bin/eslint.js src`: **0 errors, 0 warnings**.
- `node ./node_modules/typescript/bin/tsc --noEmit`: **0 errors**.
- `node ./node_modules/next/dist/bin/next build`: **Passed** (`23/23` static routes + dynamic API routes).
- Browser QA on `http://localhost:3000`: All pages (`/`, `/contact`, `/pricing`, `/extension`, `/admin`) verified with `0` console errors and `0` unexpected failed requests.

---

## 3. Environment Variables Needed in Production (Do Not Commit Secrets)
Copy variable names from [.env.example](.env.example). Local `.env.local` already has `GEMINI_API_KEY`, `GEMINI_MODEL_ID=gemini-3.5-flash-lite`, `SESSION_SECRET`, and `ADMIN_RESET_TOKEN`.

| Variable | Purpose | Required in Prod? |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | Live Gemini text + audio/video extraction | Yes (for Live mode) |
| `GEMINI_MODEL_ID` | Default `gemini-3.5-flash-lite` | Yes |
| `SESSION_SECRET` | `>=32` char secret for HMAC session cookies | Yes |
| `ADMIN_RESET_TOKEN` | Token for `/admin` & `DELETE /api/state` | Yes |
| `FIREBASE_PROJECT_ID` | Firebase project ID (Admin SDK) | Yes (for Firestore) |
| `FIREBASE_CLIENT_EMAIL` | Firebase service account email | Yes (for Firestore) |
| `FIREBASE_PRIVATE_KEY` | Firebase service account private key (`\n` escaped) | Yes (for Firestore) |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Firebase Web API key (Identity Toolkit login) | Yes (for Firebase Auth) |
| `NEXT_PUBLIC_SITE_URL` | Deployed production origin for CORS/SEO | Yes |

---

## 4. Remaining Checklist to Continue / Finalize Production
1. **Firebase Project & Rules:**
   - Run `npx -y firebase-tools@latest login`
   - Run `npx -y firebase-tools@latest use <your-project-id>`
   - Deploy security rules: `npx -y firebase-tools@latest deploy --only firestore:rules`
   - Enable Firestore daily backups / Point-in-Time Recovery (PITR) in Firebase Console.
2. **Netlify / Hosting Env Vars:**
   - Add the environment variables from Section 3 in Netlify Site Settings (or run `netlify env:set ...`).
3. **Chrome Extension Permissions (User Browser):**
   - Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select `c:\Users\Akhil Goud\OneDrive\Desktop\intellihack\chrome-extension`.
   - Set **Backend URL** in the extension popup to your deployed Netlify/Vercel URL (or `http://localhost:3000` locally) and allow microphone/tabCapture permissions when prompted.

---

## 5. Live Netlify Deployment
- **Live Site URL:** `https://aftermeet-3d-studio.netlify.app`
- **Netlify Project / Site ID:** `ab6023db-aa7d-4b48-aa22-a7a2c5a65755` (`aftermeet-3d-studio`)
- **Latest Deploy ID:** `6b0cb5aad46c88e43415a4bb`
- **Netlify Dashboard:** `https://app.netlify.com/projects/aftermeet-3d-studio`
- **Configured on Netlify:** `GEMINI_API_KEY`, `GEMINI_MODEL_ID=gemini-3.5-flash-lite`, `SESSION_SECRET`, `ADMIN_RESET_TOKEN`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_CONTACT_EMAIL`.
- **Note for Firebase Persistence on Netlify:** Once you log into Firebase (`npx -y firebase-tools@latest login`), deploy `firestore.rules`, and add `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, and `NEXT_PUBLIC_FIREBASE_API_KEY` to Netlify env vars, then re-run a deploy so Cloud Firestore replaces `MemoryLedgerStore`.

