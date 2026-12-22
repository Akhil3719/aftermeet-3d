# AfterMeet 3D — AI Commitment & Meeting-to-Action Engine

> *"Other tools remember your meetings. AfterMeet remembers your promises, and only closes them when the person waiting says they're unblocked."*

[![Next.js](https://img.shields.io/badge/Next.js-16_App_Router-black?logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?logo=typescript)](https://www.typescriptlang.org/)
[![Three.js](https://img.shields.io/badge/Three.js-3D_BlastRadius-black?logo=threedotjs)](https://threejs.org/)
[![Gemini AI](https://img.shields.io/badge/Google_Gemini-Multimodal-8e75ff?logo=google)](https://ai.google.dev/)
[![Live Demo](https://img.shields.io/badge/Live_Demo-Netlify-00C7B7?logo=netlify)](https://aftermeet-3d-studio.netlify.app)

**Live App:** [https://aftermeet-3d-studio.netlify.app](https://aftermeet-3d-studio.netlify.app)

---

## Core Capabilities

- **3D & 2D Dependency Visualization:** Interactive Three.js orbital blast-radius simulator (`src/components/BlastRadius3D.tsx`) paired with a `@xyflow/react` 2D dependency DAG (`src/components/BlastRadiusGraph.tsx`).
- **12+ Indian Code-Mixed Languages + Deterministic IST Date Resolver:** Supports Hinglish, Marathish, Telgish, Tamilish, Kannadish, Benglish, Gujlish, Manglish, Punglish, Odlish, Assamish, Urdlish, and English (`src/lib/languages.ts`, `src/lib/dateResolver.ts`), deterministically resolving `"aaj"`, `"kal"`, `"parso"`, and `"agle Monday"` in `Asia/Kolkata`.
- **Deterministic Guardrails & Satisfaction Loop:**
  - `PendingAccept -> Promised / Countered / Blocked -> DeclaredDone -> Confirmed`
  - Rejects vague owners (`"koi"`, `"hum log"`), splits multi-person owners, blocks dependency cycles (`GUARD_DEPENDENCY_CYCLE`), and protects locked decisions (`GUARD_DECISION_REVERSAL`).
- **Multimodal Upload & Live Capture:** `/api/meetings/upload` processes MP4/WebM/MP3/WAV/M4A via Gemini `inlineData` / Files API or local Whisper (`LOCAL_WHISPER_URL`), alongside a zero-network Demo Mode.
- **Manifest V3 Chrome Extension (`chrome-extension/`):** Captures live meeting context and connects directly to the AfterMeet backend.
- **Dual Persistence Layer:** Automatic Cloud Firestore + Identity Toolkit auth when Firebase env vars are configured, with zero-config local memory store fallback.

---

## Quick Start

```bash
git clone https://github.com/Akhil3719/aftermeet-3d.git
cd aftermeet-3d
npm install
cp .env.example .env.local   # Optional: Demo Mode works with zero API keys
npx vitest run               # Run deterministic guardrail & date-resolver tests
npm run dev                  # Start Next.js development server
```

## Architecture Highlights

- `src/components/BlastRadius3D.tsx` — Three.js 3D commitment & blast-radius graph
- `src/lib/orchestrator.ts` — Deterministic guardrails & clarification queue
- `src/lib/dateResolver.ts` — IST Hinglish & code-mixed date normalization
- `src/lib/gemini.ts` — Multi-model Gemini client with automatic fallback chain
- `chrome-extension/` — Manifest V3 browser companion extension
