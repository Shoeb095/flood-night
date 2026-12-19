# Flood Night — Civic Crisis Intelligence & Human-in-the-Loop Dispatch

Emergency crisis triage, geospatial command, and resource dispatch platform built for **Problem Statement 4.3 ("Flood Night: Who Gets Help First?")**.

## Public & Officer Architecture

- **Public Citizen Reporting (`/report`) & Civic Overview (`/`)** — Accessible without registration on mobile devices in **English**, **తెలుగు (Telugu)**, and **हिन्दी (Hindi)**, with optional GPS location sharing, optional voice dictation, optional photo evidence, and strict PII isolation.
- **Protected Officer Command Dashboard (`/officer`)** — Server-authenticated operational console housing **Live Flood Map**, **Incoming Report Intake**, and **Dispatch Approval**, trust & coordinated-reporting checks, auditable verification controls, and human-in-the-loop dispatch sign-off.

## Tech Stack

- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS, Leaflet (`react-leaflet`), Recharts, Lucide React
- **Backend**: Express (`server/index.ts`), Vercel Serverless (`api/*.ts`), HMAC session auth (`server/auth.ts`)
- **AI Triage**: Google Gemini API (`@google/genai`, `server/gemini.ts`) with strict JSON schema output and zero-loss fallback preservation
- **Shared Persistence**: Supabase Postgres REST (`supabase/schema.sql`) via server-side `SUPABASE_SERVICE_ROLE_KEY`, with automatic local JSON persistence (`server/.data/flood-night-state.json`) during local dev

## Gemini Triage Engine (`server/gemini.ts`)

All Google Gemini logic is centralized in [`server/gemini.ts`](server/gemini.ts):

- **Model & SDK**: Uses `@google/genai` (`gemini-3.5-flash-lite` with fallback to `gemini-3-flash-preview` and `gemini-flash-latest`) configured via `process.env.GEMINI_API_KEY`.
- **Trust & Verification Safeguards**: Separates original citizen claims from AI-extracted fields and officer-verified facts, detects duplicates/contradictions, checks wording similarity & photo SHA-256 repeats without inflating independent corroboration, and preserves citizen reports intact even if Gemini is unavailable.
- **Geospatial Guard**: Location-less reports route to `ROUTED_TO_NEEDS_VERIFICATION` with `approxCoords: null` instead of guessing map coordinates.

## Local Setup

```bash
cp .env.example .env
# Set GEMINI_API_KEY and optional OFFICER_ACCESS_CODE / SUPABASE_* vars in .env
# (When OFFICER_ACCESS_CODE is unset in local demo mode, server accepts default passcode FLOOD-OPS-2026)

npm install
npm run dev       # Starts Express API (:3001) + Vite frontend (:5173)
npm run build     # Runs tsc -b && vite build
```
