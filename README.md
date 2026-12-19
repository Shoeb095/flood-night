# Flood Night — Civic Crisis Intelligence & Human-in-the-Loop Dispatch

Emergency crisis triage, geospatial command, and resource dispatch platform built for **Problem Statement 4.3 ("Flood Night: Who Gets Help First?")**.

## Tech Stack

- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS, Leaflet (`react-leaflet`), Recharts, Lucide React
- **Backend**: Express (`server/index.ts`), Vercel Serverless (`api/triage.ts`)
- **AI Triage**: Google Gemini API (`@google/genai`, `gemini-2.5-flash`) with strict JSON schema output

## Gemini Triage Engine (`server/gemini.ts`)

All Google Gemini logic is centralized in [`server/gemini.ts`](server/gemini.ts):

- **Model & SDK**: Uses `@google/genai` (`gemini-2.5-flash`) configured via `process.env.GEMINI_API_KEY`.
- **Structured Extraction**: Enforces `responseMimeType: 'application/json'` and `responseSchema` for `incidentType`, `peopleAtRisk`, `vulnerableCount`, `landmark`, `neighborhood`, `approxCoords`, `urgency`, and `missingInfo`.
- **Geospatial Guard**: Location-less reports route to `ROUTED_TO_NEEDS_VERIFICATION` with `approxCoords: null` instead of guessing map coordinates.
- **Deduplication & Contradictions**: Matches incoming reports against active clusters, merges corroborated duplicates, and flags conflicting claims while recomputing Reliability Scores (`0–100`).
- **Transparent Fallback**: Falls back to deterministic rule-based triage only if `GEMINI_API_KEY` is missing or rate-limited, explicitly tagging responses with `source: 'deterministic-fallback'`.

## Workspace Architecture

- [`server/gemini.ts`](server/gemini.ts) — Centralized Gemini `gemini-2.5-flash` triage & fallback engine
- [`server/index.ts`](server/index.ts) — Express API (`POST /api/triage`, `GET /api/health`) and static serving
- [`api/triage.ts`](api/triage.ts) — Vercel serverless endpoint wrapper
- [`src/context/FloodContext.tsx`](src/context/FloodContext.tsx) — Persisted operational state, incident clustering, contradiction resolution, and officer audit log
- [`src/utils/triageLogic.ts`](src/utils/triageLogic.ts) — Composite priority scoring and multi-neighborhood dispatch wave recommendations
- [`src/components/`](src/components) — `Navbar`, `FloodNightLogo`, `CommandStatusBar`, `FloodMapView`, `IncidentIntelligencePanel`, `OperationalChartsPanel`, `CivicTileLayer`, `ReportIntakeView`, `DispatchApprovalView`, `Footer`

## Local Setup

```bash
cp .env.example .env
# Set GEMINI_API_KEY in .env (optional: VITE_CARTO_API_KEY)

npm install
npm run dev       # Starts Express API (:3001) + Vite frontend (:5173)
npm run build     # Runs tsc -b && vite build
```
