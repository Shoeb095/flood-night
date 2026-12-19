import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  AIAnalysisStatus,
  ClusterSummaryForAI,
  Coordinates,
  GeminiTriageResponse,
  IntakeSubmissionRecord,
  PersistedFloodState,
  PersistenceInfo,
  PublicCitizenReceipt,
  ReportChannel,
} from '../src/types/flood.js';
import { applyTriageToState, createSeedState } from '../src/utils/stateTransitions.js';
import { triageReportWithGemini } from './gemini.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '.data');
const DATA_FILE = path.join(DATA_DIR, 'flood-night-state.json');
const SUPABASE_ROW_ID = 'default';

let memoryStore: PersistedFloodState | null = null;

function getSupabaseConfig(): { url: string; key: string; usingServiceRole: boolean } | null {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const anonKey =
    process.env.SUPABASE_ANON_KEY?.trim() || process.env.SUPABASE_KEY?.trim();
  const key = serviceKey || anonKey;
  if (!url || !key) return null;
  return { url, key, usingServiceRole: Boolean(serviceKey) };
}

export function getPersistenceInfo(): PersistenceInfo {
  const supa = getSupabaseConfig();
  if (supa) {
    return {
      mode: 'supabase',
      sharedAcrossDevices: true,
      label: supa.usingServiceRole
        ? 'Supabase Postgres (Server RLS Protected)'
        : 'Supabase Postgres (Shared Store)',
    };
  }
  if (!process.env.VERCEL) {
    return {
      mode: 'server-file',
      sharedAcrossDevices: true,
      label: 'Server Persistent Store (Local Shared)',
    };
  }
  return {
    mode: 'memory-volatile',
    sharedAcrossDevices: false,
    label: 'Warm Memory Only — Configure Supabase for cross-device sync',
  };
}

function normalizeState(raw: unknown): PersistedFloodState {
  if (!raw || typeof raw !== 'object') {
    return createSeedState();
  }
  const parsed = raw as Partial<PersistedFloodState>;
  if (
    !Array.isArray(parsed.clusters) ||
    !Array.isArray(parsed.unverifiedReports) ||
    !Array.isArray(parsed.units) ||
    !Array.isArray(parsed.decisionLog)
  ) {
    return createSeedState();
  }
  return {
    clusters: parsed.clusters,
    unverifiedReports: parsed.unverifiedReports,
    units: parsed.units,
    decisionLog: parsed.decisionLog,
    rejectedRecommendationClusterIds: Array.isArray(parsed.rejectedRecommendationClusterIds)
      ? parsed.rejectedRecommendationClusterIds
      : [],
    intakeSubmissions: Array.isArray(parsed.intakeSubmissions) ? parsed.intakeSubmissions : [],
    revision: typeof parsed.revision === 'number' ? parsed.revision : 1,
    updatedAtISO:
      typeof parsed.updatedAtISO === 'string' ? parsed.updatedAtISO : new Date().toISOString(),
  };
}

async function readFromSupabase(cfg: { url: string; key: string }): Promise<PersistedFloodState | null> {
  const endpoint = `${cfg.url}/rest/v1/flood_night_state?id=eq.${encodeURIComponent(
    SUPABASE_ROW_ID
  )}&select=state,revision`;
  const res = await fetch(endpoint, {
    method: 'GET',
    headers: {
      apikey: cfg.key,
      Authorization: `Bearer ${cfg.key}`,
      Accept: 'application/json',
    },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Supabase read failed (${res.status}): ${text.slice(0, 160)}`);
  }
  const rows = (await res.json()) as Array<{ state?: unknown }>;
  if (!Array.isArray(rows) || rows.length === 0 || !rows[0]?.state) {
    return null;
  }
  return normalizeState(rows[0].state);
}

async function writeToSupabase(
  cfg: { url: string; key: string },
  state: PersistedFloodState
): Promise<void> {
  const endpoint = `${cfg.url}/rest/v1/flood_night_state`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      apikey: cfg.key,
      Authorization: `Bearer ${cfg.key}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify({
      id: SUPABASE_ROW_ID,
      state,
      revision: state.revision,
      updated_at: state.updatedAtISO,
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Supabase write failed (${res.status}): ${text.slice(0, 160)}`);
  }
}

export async function loadSharedState(): Promise<{
  state: PersistedFloodState;
  persistence: PersistenceInfo;
}> {
  const persistence = getPersistenceInfo();
  const supa = getSupabaseConfig();

  if (supa) {
    try {
      const existing = await readFromSupabase(supa);
      if (existing) {
        memoryStore = existing;
        return { state: existing, persistence };
      }
      const seed = memoryStore ?? createSeedState();
      await writeToSupabase(supa, seed);
      memoryStore = seed;
      return { state: seed, persistence };
    } catch (err) {
      console.warn(
        '[Flood Night] Supabase load fallback to memory store:',
        err instanceof Error ? err.message : err
      );
      if (!memoryStore) {
        memoryStore = createSeedState();
      }
      return {
        state: memoryStore,
        persistence: {
          mode: 'memory-volatile',
          sharedAcrossDevices: false,
          label: 'Warm Memory Fallback (Supabase unavailable)',
        },
      };
    }
  }

  if (!process.env.VERCEL) {
    try {
      const content = await fs.readFile(DATA_FILE, 'utf8');
      const parsed = normalizeState(JSON.parse(content));
      memoryStore = parsed;
      return { state: parsed, persistence };
    } catch {
      const seed = memoryStore ?? createSeedState();
      await saveSharedState(seed);
      return { state: seed, persistence };
    }
  }

  if (!memoryStore) {
    memoryStore = createSeedState();
  }
  return { state: memoryStore, persistence };
}

export async function saveSharedState(state: PersistedFloodState): Promise<{
  state: PersistedFloodState;
  persistence: PersistenceInfo;
}> {
  const persistence = getPersistenceInfo();
  const normalized = normalizeState(state);
  const supa = getSupabaseConfig();

  if (supa) {
    try {
      await writeToSupabase(supa, normalized);
      memoryStore = normalized;
      return { state: normalized, persistence };
    } catch (err) {
      console.warn(
        '[Flood Night] Supabase save fallback to memory store:',
        err instanceof Error ? err.message : err
      );
      memoryStore = normalized;
      return {
        state: normalized,
        persistence: {
          mode: 'memory-volatile',
          sharedAcrossDevices: false,
          label: 'Warm Memory Fallback (Supabase unavailable)',
        },
      };
    }
  }

  if (!process.env.VERCEL) {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(DATA_FILE, JSON.stringify(normalized, null, 2), 'utf8');
    memoryStore = normalized;
    return { state: normalized, persistence };
  }

  memoryStore = normalized;
  return { state: normalized, persistence };
}

export async function resetSharedState(): Promise<{
  state: PersistedFloodState;
  persistence: PersistenceInfo;
}> {
  const seed = createSeedState();
  return saveSharedState(seed);
}

export interface CitizenSubmissionRequest {
  channel?: ReportChannel;
  text: string;
  locationHint?: string;
  peopleAffected?: number;
  specialAssistanceCount?: number;
  contactInfo?: string;
  submittedCoords?: Coordinates;
  evidenceImage?: string;
  evidenceCaption?: string;
  resolvedUnverifiedId?: string;
  simulateAiFailure?: boolean;
}

export function buildPublicCitizenReceipt(submission: IntakeSubmissionRecord): PublicCitizenReceipt {
  const loc =
    submission.landmarkInput ||
    submission.triage.extracted.landmark ||
    submission.triage.extracted.neighborhood ||
    (submission.submittedCoords ? 'GPS coordinates shared' : 'Location pending verification');

  return {
    reportId: submission.reportId,
    submittedAt: submission.submittedAt,
    channel: submission.channel,
    verificationStatus: submission.verificationStatus,
    incidentType: submission.triage.extracted.incidentType,
    urgency: submission.triage.extracted.urgency,
    locationLabel: loc,
    aiStatus: submission.aiStatus,
    requiresVerification:
      submission.verificationStatus === 'Needs verification' ||
      submission.verificationStatus === 'New report' ||
      submission.verificationStatus === 'Contradictory information',
    routingAction: submission.triage.action,
    targetClusterId: submission.targetClusterId,
    unverifiedId: submission.unverifiedId,
  };
}

function buildEmergencyPreserveTriage(req: CitizenSubmissionRequest, reason: string): GeminiTriageResponse {
  const hasVulnerable = (req.specialAssistanceCount ?? 0) > 0;
  return {
    source: 'deterministic-fallback',
    fallbackReason: reason,
    action: 'ROUTED_TO_NEEDS_VERIFICATION',
    targetClusterId: null,
    suggestedClusterTitle: req.locationHint?.trim() || 'Pending Manual Triage',
    extracted: {
      incidentType: 'Unverified Distress',
      peopleAtRisk: req.peopleAffected ?? 1,
      vulnerableCount: req.specialAssistanceCount ?? 0,
      landmark: req.locationHint?.trim() || null,
      neighborhood: null,
      approxCoords: null,
      urgency: hasVulnerable ? 'Critical' : 'High',
      missingInfo: [
        'Automated AI analysis failed — held safely for immediate duty-officer review',
        ...(req.locationHint?.trim() || req.submittedCoords
          ? []
          : ['Exact street, landmark, or GPS location missing']),
      ],
    },
    contradictionDetected: false,
    contradictionSummary: null,
    reliabilityScore: 35,
    reliabilityDelta: 0,
    reliabilityBreakdown: {
      corroboration: 0,
      specificity: req.locationHint?.trim() || req.submittedCoords ? 15 : 8,
      consistency: 12,
      recency: 12,
    },
    reasoning: reason,
    whyFirst:
      'Preserved automatically with manual triage pending because AI processing failed; original citizen submission kept intact.',
  };
}

export async function submitReportWithSharedPersistence(
  req: CitizenSubmissionRequest
): Promise<{
  receipt: PublicCitizenReceipt;
  submission: IntakeSubmissionRecord;
  state: PersistedFloodState;
  persistence: PersistenceInfo;
}> {
  const { state: currentState } = await loadSharedState();

  const existingClusters: ClusterSummaryForAI[] = currentState.clusters.map((c) => ({
    id: c.id,
    title: c.title,
    neighborhood: c.neighborhood,
    landmark: c.landmark,
    incidentType: c.incidentType,
    coords: c.coords,
    reliabilityScore: c.reliabilityScore,
    peopleAtRisk: c.peopleAtRisk,
    recentTexts: c.reports.slice(0, 3).map((r) => r.text),
  }));

  const channel: ReportChannel = req.channel ?? 'Citizen Web Portal';
  const evidenceHash = req.evidenceImage
    ? crypto.createHash('sha256').update(req.evidenceImage).digest('hex')
    : undefined;

  let triageResult: GeminiTriageResponse;
  let aiStatus: AIAnalysisStatus;

  try {
    if (req.simulateAiFailure) {
      throw new Error('AI triage unavailable for manual fallback verification test.');
    }
    triageResult = await triageReportWithGemini({
      channel,
      text: req.text.trim(),
      reporterLabel: req.contactInfo?.trim() || undefined,
      locationHint: req.locationHint?.trim() || undefined,
      submittedCoords: req.submittedCoords,
      peopleAffected: req.peopleAffected,
      specialAssistanceCount: req.specialAssistanceCount,
      hasEvidenceImage: Boolean(req.evidenceImage),
      existingClusters,
    });
    aiStatus = triageResult.source === 'deterministic-fallback' ? 'fallback' : 'completed';
  } catch (err) {
    const reason =
      err instanceof Error
        ? `Gemini AI unavailable (${err.message}); original report saved for manual officer review.`
        : 'Gemini AI unavailable; original report saved for manual officer review.';
    triageResult = buildEmergencyPreserveTriage(req, reason);
    aiStatus = 'failed';
  }

  const { nextState, submission } = applyTriageToState(
    currentState,
    {
      channel,
      text: req.text.trim(),
      reporterLabel: req.contactInfo?.trim() || undefined,
      locationHint: req.locationHint?.trim() || undefined,
      peopleAffected: req.peopleAffected,
      specialAssistanceCount: req.specialAssistanceCount,
      evidenceImage: req.evidenceImage,
      evidenceCaption: req.evidenceCaption,
      evidenceHash,
      resolvedUnverifiedId: req.resolvedUnverifiedId,
      submittedCoords: req.submittedCoords,
      aiStatus,
    },
    triageResult
  );

  const saved = await saveSharedState(nextState);
  return {
    receipt: buildPublicCitizenReceipt(submission),
    submission,
    state: saved.state,
    persistence: saved.persistence,
  };
}
