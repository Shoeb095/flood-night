import type {
  ClusterSummaryForAI,
  Coordinates,
  GeminiTriageResponse,
  IncidentType,
  IntakeSubmissionRecord,
  PersistedFloodState,
  PublicCitizenReceipt,
  ReliabilityBreakdown,
  UrgencyLevel,
} from '../types/flood.js';
import { applyTriageToState, createSeedState } from './stateTransitions.js';

export const FLOOD_STATE_STORAGE_KEY = 'flood_night_state_v2';
const LEGACY_STORAGE_KEY = 'flood_night_state_v1';
const PENDING_FALLBACK_KEY = 'flood_night_pending_local_submissions_v1';

export interface LocalCitizenSubmissionInput {
  text: string;
  locationHint?: string;
  submittedCoords?: Coordinates;
  peopleAffected?: number;
  specialAssistanceCount?: number;
  contactInfo?: string;
  evidenceImage?: string;
  evidenceCaption?: string;
}

export interface PendingLocalSubmission {
  reportId: string;
  submittedAtISO: string;
  input: LocalCitizenSubmissionInput;
  triage: GeminiTriageResponse;
}

const KNOWN_LOCATIONS: Array<{
  keywords: string[];
  neighborhood: string;
  landmark: string;
  lat: number;
  lng: number;
}> = [
  {
    keywords: ['uppal', 'c142', 'ramanthapur', 'uppal bridge'],
    neighborhood: 'Uppal',
    landmark: 'Uppal Ring Road Bridge West Approach',
    lat: 17.3984,
    lng: 78.5583,
  },
  {
    keywords: ['tarnaka', 'st. ann', 'st ann', 'osmania', 'lane 4'],
    neighborhood: 'Tarnaka',
    landmark: 'Lane 4 behind St. Ann’s College, Tarnaka',
    lat: 17.4278,
    lng: 78.5326,
  },
  {
    keywords: ['nacharam', 'mallapur', 'ida', 'packaging shed'],
    neighborhood: 'Nacharam',
    landmark: 'Nacharam IDA Main Nala Culvert near Mallapur Rd',
    lat: 17.4328,
    lng: 78.5675,
  },
  {
    keywords: ['habsiguda', 'substation', '132kv', 'tsspdcl', 'street no. 8', 'street 8'],
    neighborhood: 'Habsiguda',
    landmark: 'Habsiguda Street No. 8 near TSSPDCL Substation',
    lat: 17.4196,
    lng: 78.5453,
  },
  {
    keywords: ['lb nagar', 'l.b. nagar', 'underpass', 'ring road'],
    neighborhood: 'LB Nagar',
    landmark: 'LB Nagar Junction Underpass',
    lat: 17.3457,
    lng: 78.5522,
  },
  {
    keywords: ['ghatkesar', 'peerzadiguda', 'arch gate'],
    neighborhood: 'Ghatkesar Corridor',
    landmark: 'Peerzadiguda – Ghatkesar Feeder Road',
    lat: 17.4442,
    lng: 78.6295,
  },
  {
    keywords: ['malkajgiri', 'safilguda', 'anandbagh', 'railway underbridge'],
    neighborhood: 'Malkajgiri',
    landmark: 'Malkajgiri Railway Underbridge',
    lat: 17.4486,
    lng: 78.5382,
  },
  {
    keywords: ['kothapet', 'dilsukhnagar', 'chaitanyapuri'],
    neighborhood: 'Kothapet',
    landmark: 'Kothapet Musi Low-Lying Bank',
    lat: 17.3713,
    lng: 78.5432,
  },
  {
    keywords: ['secunderabad', 'parade ground', 'begumpet', 'patny'],
    neighborhood: 'Secunderabad',
    landmark: 'Secunderabad Low-Lying Corridor',
    lat: 17.4416,
    lng: 78.4965,
  },
  {
    keywords: ['charminar', 'old city', 'falaknuma'],
    neighborhood: 'Old City',
    landmark: 'Charminar – Old City Low-Lying Approach',
    lat: 17.3616,
    lng: 78.4747,
  },
];

export function sortIntakeSubmissionsNewestFirst(
  list: IntakeSubmissionRecord[]
): IntakeSubmissionRecord[] {
  return [...list].sort((a, b) => {
    const ta = Date.parse(a.submittedAtISO || '');
    const tb = Date.parse(b.submittedAtISO || '');
    const validA = Number.isFinite(ta);
    const validB = Number.isFinite(tb);
    if (validA && validB) {
      return tb - ta;
    }
    if (validB) return 1;
    if (validA) return -1;
    return 0;
  });
}

export function normalizePersistedFloodState(raw: unknown): PersistedFloodState {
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
    intakeSubmissions: Array.isArray(parsed.intakeSubmissions)
      ? sortIntakeSubmissionsNewestFirst(parsed.intakeSubmissions)
      : [],
    revision: typeof parsed.revision === 'number' ? parsed.revision : 1,
    updatedAtISO:
      typeof parsed.updatedAtISO === 'string' ? parsed.updatedAtISO : new Date().toISOString(),
  };
}

export function loadStoredFloodState(): PersistedFloodState {
  try {
    const raw =
      localStorage.getItem(FLOOD_STATE_STORAGE_KEY) ||
      localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw) {
      return normalizePersistedFloodState(JSON.parse(raw));
    }
  } catch {
    // Ignore storage access errors
  }
  return createSeedState();
}

export function saveStoredFloodState(state: PersistedFloodState): void {
  try {
    localStorage.setItem(FLOOD_STATE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota/private-mode storage failures
  }
}

export function readPendingLocalSubmissions(): PendingLocalSubmission[] {
  try {
    const raw = localStorage.getItem(PENDING_FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PendingLocalSubmission[]) : [];
  } catch {
    return [];
  }
}

export function clearPendingLocalSubmissions(): void {
  try {
    localStorage.removeItem(PENDING_FALLBACK_KEY);
  } catch {
    // Ignore
  }
}

function buildClientFallbackTriage(
  input: LocalCitizenSubmissionInput,
  existingClusters: ClusterSummaryForAI[]
): GeminiTriageResponse {
  const combined = `${input.text} ${input.locationHint ?? ''}`.toLowerCase();

  let incidentType: IncidentType = 'Waterlogging';
  if (/spark|live wire|electric|substation|transformer|shock/i.test(combined)) {
    incidentType = 'Electrical Hazard';
  } else if (/insulin|diabetic|dialysis|oxygen|ambulance|medical|pregnant/i.test(combined)) {
    incidentType = 'Medical Evacuation';
  } else if (/trapped|stranded|cannot walk|unable to climb|roof|mezzanine|ground floor|chest/i.test(combined)) {
    incidentType = 'Trapped Residents';
  } else if (/nala|culvert|drain/i.test(combined)) {
    incidentType = 'Drain Overflow';
  } else if (/underpass|underbridge|road|bridge|bus|auto|cab/i.test(combined)) {
    incidentType = 'Road Submersion';
  }

  const vulnerableCount = input.specialAssistanceCount ?? (
    /elderly|senior|infant|baby|child|children|pregnant|diabetic/i.test(combined) ? 1 : 0
  );
  const peopleAtRisk = Math.max(
    vulnerableCount,
    input.peopleAffected ?? (/family|people|residents|commuters|workers/i.test(combined) ? 4 : 1)
  );

  let urgency: UrgencyLevel = 'High';
  if (vulnerableCount > 0 || /chest|trapped|spark|critical|drowning|immediate/i.test(combined)) {
    urgency = 'Critical';
  } else if (/ankle|slow|passable|minor/i.test(combined)) {
    urgency = 'Moderate';
  }

  const matchedLocation = KNOWN_LOCATIONS.find((loc) =>
    loc.keywords.some((kw) => combined.includes(kw))
  );
  const hasSubmittedCoords = Boolean(input.submittedCoords);
  const fallbackReason =
    'Backend API unreachable during submission; triaged locally and saved into browser command state.';

  if (!matchedLocation && !hasSubmittedCoords && !input.locationHint?.trim()) {
    return {
      source: 'deterministic-fallback',
      fallbackReason,
      action: 'ROUTED_TO_NEEDS_VERIFICATION',
      targetClusterId: null,
      suggestedClusterTitle: 'Unlocated Distress Report',
      extracted: {
        incidentType: incidentType === 'Waterlogging' ? 'Unverified Distress' : incidentType,
        peopleAtRisk,
        vulnerableCount,
        landmark: null,
        neighborhood: null,
        approxCoords: null,
        urgency,
        missingInfo: ['Specific ward/neighborhood name', 'Verifiable street landmark or GPS pin'],
      },
      contradictionDetected: false,
      contradictionSummary: null,
      reliabilityScore: 28,
      reliabilityDelta: 0,
      reliabilityBreakdown: {
        corroboration: 8,
        specificity: 4,
        consistency: 8,
        recency: 8,
      },
      reasoning:
        'Saved locally with Geospatial Guard: report lacks an identifiable neighborhood, landmark, or coordinates and is held in Verification Queue.',
      whyFirst: 'Hold for location confirmation before committing rescue dispatch.',
    };
  }

  const effectiveLandmark =
    input.locationHint?.trim() ||
    matchedLocation?.landmark ||
    'Citizen Web Portal Coordinate Pin';
  const effectiveNeighborhood = matchedLocation?.neighborhood || input.locationHint?.trim() || 'Hyderabad Sector';

  const matchedCluster = existingClusters.find((c) => {
    if (matchedLocation) {
      if (
        c.neighborhood.toLowerCase() === matchedLocation.neighborhood.toLowerCase() ||
        matchedLocation.keywords.some(
          (kw) => c.title.toLowerCase().includes(kw) || c.landmark.toLowerCase().includes(kw)
        )
      ) {
        return true;
      }
    }
    if (input.submittedCoords) {
      const dLat = c.coords.lat - input.submittedCoords.lat;
      const dLng = c.coords.lng - input.submittedCoords.lng;
      return Math.hypot(dLat, dLng) <= 0.011;
    }
    return false;
  });

  if (matchedCluster) {
    const breakdown: ReliabilityBreakdown = {
      corroboration: 34,
      specificity: input.evidenceImage ? 29 : 26,
      consistency: 18,
      recency: 14,
    };
    const score =
      breakdown.corroboration +
      breakdown.specificity +
      breakdown.consistency +
      breakdown.recency;
    return {
      source: 'deterministic-fallback',
      fallbackReason,
      action: 'MERGED_INTO_CLUSTER',
      targetClusterId: matchedCluster.id,
      suggestedClusterTitle: matchedCluster.title,
      extracted: {
        incidentType,
        peopleAtRisk,
        vulnerableCount,
        landmark: effectiveLandmark,
        neighborhood: effectiveNeighborhood,
        approxCoords: matchedCluster.coords,
        urgency,
        missingInfo: [],
      },
      contradictionDetected: false,
      contradictionSummary: null,
      reliabilityScore: score,
      reliabilityDelta: score - matchedCluster.reliabilityScore,
      reliabilityBreakdown: breakdown,
      reasoning: `Saved locally and linked to existing cluster ${matchedCluster.id} (${matchedCluster.title}).`,
      whyFirst: `Corroborated Citizen Web Portal report in ${effectiveNeighborhood} (${score}/100 reliability).`,
    };
  }

  const finalCoords = input.submittedCoords ??
    (matchedLocation ? { lat: matchedLocation.lat, lng: matchedLocation.lng } : null);

  if (!finalCoords) {
    // Location hint provided without known Hyderabad ward or GPS -> keep in verification queue safely
    return {
      source: 'deterministic-fallback',
      fallbackReason,
      action: 'ROUTED_TO_NEEDS_VERIFICATION',
      targetClusterId: null,
      suggestedClusterTitle: effectiveLandmark,
      extracted: {
        incidentType,
        peopleAtRisk,
        vulnerableCount,
        landmark: effectiveLandmark,
        neighborhood: null,
        approxCoords: null,
        urgency,
        missingInfo: ['GPS coordinates or recognized sector pin'],
      },
      contradictionDetected: false,
      contradictionSummary: null,
      reliabilityScore: 42,
      reliabilityDelta: 0,
      reliabilityBreakdown: {
        corroboration: 10,
        specificity: 14,
        consistency: 10,
        recency: 8,
      },
      reasoning:
        'Saved locally with Geospatial Guard: landmark noted for officer review before assigning map coordinates.',
      whyFirst: 'Verify exact street coordinates and dispatch priority.',
    };
  }

  const breakdown: ReliabilityBreakdown = {
    corroboration: 18,
    specificity: input.evidenceImage ? 28 : hasSubmittedCoords ? 26 : 24,
    consistency: 17,
    recency: 14,
  };
  const score =
    breakdown.corroboration +
    breakdown.specificity +
    breakdown.consistency +
    breakdown.recency;

  return {
    source: 'deterministic-fallback',
    fallbackReason,
    action: 'CREATED_NEW_CLUSTER',
    targetClusterId: null,
    suggestedClusterTitle: `${effectiveNeighborhood} — ${effectiveLandmark}`,
    extracted: {
      incidentType,
      peopleAtRisk,
      vulnerableCount,
      landmark: effectiveLandmark,
      neighborhood: effectiveNeighborhood,
      approxCoords: finalCoords,
      urgency,
      missingInfo: ['Secondary channel corroboration'],
    },
    contradictionDetected: false,
    contradictionSummary: null,
    reliabilityScore: score,
    reliabilityDelta: 0,
    reliabilityBreakdown: breakdown,
    reasoning: `Saved locally via Citizen Web Portal fallback for ${effectiveLandmark}.`,
    whyFirst: `New ${urgency.toLowerCase()} Citizen Web Portal report in ${effectiveNeighborhood} (${peopleAtRisk} at risk).`,
  };
}

export function saveCitizenReportLocallyFallback(
  input: LocalCitizenSubmissionInput,
  serverReceipt?: PublicCitizenReceipt
): {
  receipt: PublicCitizenReceipt;
} {
  const prevState = loadStoredFloodState();
  const existingClusters: ClusterSummaryForAI[] = prevState.clusters.map((c) => ({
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

  const triage = buildClientFallbackTriage(input, existingClusters);
  if (serverReceipt?.routingAction) {
    if (
      serverReceipt.routingAction === 'MERGED_INTO_CLUSTER' &&
      serverReceipt.targetClusterId &&
      existingClusters.some((c) => c.id === serverReceipt.targetClusterId)
    ) {
      triage.action = 'MERGED_INTO_CLUSTER';
      triage.targetClusterId = serverReceipt.targetClusterId;
    } else if (serverReceipt.routingAction === 'ROUTED_TO_NEEDS_VERIFICATION') {
      triage.action = 'ROUTED_TO_NEEDS_VERIFICATION';
      triage.targetClusterId = null;
    } else if (serverReceipt.routingAction === 'CREATED_NEW_CLUSTER') {
      triage.action = 'CREATED_NEW_CLUSTER';
      triage.targetClusterId = null;
    }
  }

  const { nextState, submission } = applyTriageToState(
    prevState,
    {
      channel: 'Citizen Web Portal',
      text: input.text.trim(),
      reporterLabel: input.contactInfo?.trim() || undefined,
      locationHint: input.locationHint?.trim() || undefined,
      peopleAffected: input.peopleAffected,
      specialAssistanceCount: input.specialAssistanceCount,
      evidenceImage: input.evidenceImage,
      evidenceCaption: input.evidenceCaption,
      submittedCoords: input.submittedCoords,
      aiStatus: 'fallback',
    },
    triage
  );

  const normalizedNextState: PersistedFloodState = {
    ...nextState,
    intakeSubmissions: sortIntakeSubmissionsNewestFirst(nextState.intakeSubmissions),
  };
  saveStoredFloodState(normalizedNextState);

  try {
    const pending = readPendingLocalSubmissions();
    pending.push({
      reportId: serverReceipt?.reportId || submission.reportId,
      submittedAtISO: submission.submittedAtISO,
      input,
      triage,
    });
    localStorage.setItem(PENDING_FALLBACK_KEY, JSON.stringify(pending.slice(-20)));
  } catch {
    // Ignore
  }

  const locationLabel =
    submission.landmarkInput ||
    submission.triage.extracted.landmark ||
    submission.triage.extracted.neighborhood ||
    (submission.submittedCoords ? 'GPS coordinates shared' : 'Location pending verification');

  return {
    receipt: {
      reportId: submission.reportId,
      submittedAt: submission.submittedAt,
      channel: 'Citizen Web Portal',
      verificationStatus: submission.verificationStatus,
      incidentType: submission.triage.extracted.incidentType,
      urgency: submission.triage.extracted.urgency,
      locationLabel,
      aiStatus: 'fallback',
      requiresVerification:
        submission.verificationStatus === 'Needs verification' ||
        submission.verificationStatus === 'New report' ||
        submission.verificationStatus === 'Contradictory information',
      routingAction: submission.triage.action,
      targetClusterId: submission.targetClusterId,
      unverifiedId: submission.unverifiedId,
    },
  };
}
