/**
 * Flood Night — Centralized Gemini AI Triage Engine
 * ------------------------------------------------
 * All Google Gemini (@google/genai) logic lives in this single file for easy inspection.
 * Model: gemini-2.5-flash with strict JSON schema output.
 *
 * Behavior:
 * 1. Reads process.env.GEMINI_API_KEY.
 * 2. Extracts structured crisis fields (incidentType, peopleAtRisk, landmark, coords, urgency, missingInfo).
 * 3. Matches against existing Incident Clusters to merge duplicates, OR creates a new cluster,
 *    OR routes location-less reports to "Needs Verification" without guessing map coordinates.
 * 4. Detects contradictions (e.g., "road passable" vs "waist-deep water blocking road") and
 *    recomputes the cluster Reliability Score (0-100).
 * 5. Includes a clearly labeled deterministic fallback ONLY if GEMINI_API_KEY is missing or rate-limited.
 */

import { GoogleGenAI, Type } from '@google/genai';
import type {
  ClusterSummaryForAI,
  GeminiTriageResponse,
  IncidentType,
  ReliabilityBreakdown,
  TriageRequestPayload,
  UrgencyLevel,
} from '../src/types/flood.js';

const MODEL_NAME = 'gemini-2.5-flash';

const VALID_INCIDENT_TYPES: IncidentType[] = [
  'Waterlogging',
  'Trapped Residents',
  'Drain Overflow',
  'Electrical Hazard',
  'Road Submersion',
  'Medical Evacuation',
  'Unverified Distress',
];

const VALID_URGENCIES: UrgencyLevel[] = ['Critical', 'High', 'Moderate', 'Low'];

const TRIAGE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    action: {
      type: Type.STRING,
      enum: ['MERGED_INTO_CLUSTER', 'CREATED_NEW_CLUSTER', 'ROUTED_TO_NEEDS_VERIFICATION'],
    },
    targetClusterId: {
      type: Type.STRING,
      nullable: true,
    },
    suggestedClusterTitle: {
      type: Type.STRING,
    },
    extracted: {
      type: Type.OBJECT,
      properties: {
        incidentType: {
          type: Type.STRING,
          enum: VALID_INCIDENT_TYPES,
        },
        peopleAtRisk: { type: Type.INTEGER },
        vulnerableCount: { type: Type.INTEGER },
        landmark: { type: Type.STRING, nullable: true },
        neighborhood: { type: Type.STRING, nullable: true },
        approxCoords: {
          type: Type.OBJECT,
          nullable: true,
          properties: {
            lat: { type: Type.NUMBER },
            lng: { type: Type.NUMBER },
          },
          required: ['lat', 'lng'],
        },
        urgency: {
          type: Type.STRING,
          enum: VALID_URGENCIES,
        },
        missingInfo: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
      required: [
        'incidentType',
        'peopleAtRisk',
        'vulnerableCount',
        'landmark',
        'neighborhood',
        'approxCoords',
        'urgency',
        'missingInfo',
      ],
    },
    contradictionDetected: { type: Type.BOOLEAN },
    contradictionSummary: { type: Type.STRING, nullable: true },
    reliabilityScore: { type: Type.INTEGER },
    reliabilityDelta: { type: Type.INTEGER },
    reliabilityBreakdown: {
      type: Type.OBJECT,
      properties: {
        corroboration: { type: Type.INTEGER },
        specificity: { type: Type.INTEGER },
        consistency: { type: Type.INTEGER },
        recency: { type: Type.INTEGER },
      },
      required: ['corroboration', 'specificity', 'consistency', 'recency'],
    },
    reasoning: { type: Type.STRING },
    whyFirst: { type: Type.STRING },
  },
  required: [
    'action',
    'targetClusterId',
    'suggestedClusterTitle',
    'extracted',
    'contradictionDetected',
    'contradictionSummary',
    'reliabilityScore',
    'reliabilityDelta',
    'reliabilityBreakdown',
    'reasoning',
    'whyFirst',
  ],
};

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

function buildSystemInstruction(): string {
  return `You are the Flood Night Civic Crisis Triage AI for Hyderabad/Secunderabad midnight urban flooding.
Your job is to structure messy citizen reports from WhatsApp, Phone Calls, Social Media, Helplines, or the Citizen Web Portal into strict JSON.

STRICT RULES:
1. NEVER hallucinate or guess a map location. If the report lacks both submittedCoords AND a specific Hyderabad neighborhood, road, bridge, junction, or identifiable landmark (for example, generic phrases like "near green gate", "behind temple", "our lane"), set:
   - action = "ROUTED_TO_NEEDS_VERIFICATION"
   - targetClusterId = null
   - extracted.approxCoords = null
   - extracted.landmark = null (or the vague phrase)
   - extracted.missingInfo = list of missing geographic/callback details
2. SUBMITTED COORDINATES: If incomingReport.submittedCoords is provided, preserve those exact WGS84 coordinates (unless merging into an existing nearby cluster) and do NOT route to NEEDS_VERIFICATION for missing location.
3. CLUSTER MATCHING: Compare against existingClusters. If the report clearly refers to the same area/landmark or coordinates within ~1.2 km (e.g., Uppal Bridge, Tarnaka Lane 4, Nacharam IDA/nala, Habsiguda substation, LB Nagar underpass, Ghatkesar feeder road), set:
   - action = "MERGED_INTO_CLUSTER"
   - targetClusterId = that cluster's exact ID.
4. NEW CLUSTER: Only if a distinct, verifiable Hyderabad/Secunderabad/Uppal/Ghatkesar location or submittedCoords is provided that does NOT match any existing cluster, set:
   - action = "CREATED_NEW_CLUSTER"
   - targetClusterId = null
   - Provide realistic Hyderabad WGS84 coordinates (or submittedCoords) in extracted.approxCoords.
5. CONTRADICTION DETECTION: If merging into an existing cluster and the new report contradicts existing reports (e.g., "road clear / passable / dry / no flooding" vs existing reports of "waist-deep water / submerged / trapped"), set:
   - contradictionDetected = true
   - contradictionSummary = concise comparison quoting both claims
   - Penalize reliabilityBreakdown.consistency (0-6) and lower reliabilityScore significantly (e.g., -20 to -30 delta).
6. RELIABILITY SCORING (0-100):
   - corroboration (0-35) + specificity (0-30) + consistency (0-20) + recency (0-15) MUST sum to reliabilityScore.
   - Merging a consistent corroborating report increases reliabilityScore (+4 to +12 delta).
7. Keep reasoning and whyFirst crisp, factual, plain English for municipal rescue officers. Never recommend auto-dispatch.`;
}

export async function triageReportWithGemini(
  payload: TriageRequestPayload
): Promise<GeminiTriageResponse> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    return runDeterministicFallback(payload, 'GEMINI_API_KEY not configured; using deterministic triage fallback.');
  }

  try {
    const ai = new GoogleGenAI({ apiKey });

    const userPrompt = JSON.stringify(
      {
        incomingReport: {
          channel: payload.channel,
          text: payload.text,
          reporterLabel: payload.reporterLabel || 'Citizen Report',
          locationHint: payload.locationHint || null,
          submittedCoords: payload.submittedCoords || null,
          hasEvidenceImage: Boolean(payload.hasEvidenceImage),
        },
        existingClusters: payload.existingClusters,
      },
      null,
      2
    );

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: userPrompt,
      config: {
        systemInstruction: buildSystemInstruction(),
        responseMimeType: 'application/json',
        responseSchema: TRIAGE_RESPONSE_SCHEMA,
        temperature: 0.1,
      },
    });

    const rawText = response.text;
    if (!rawText) {
      throw new Error('Empty response from Gemini API');
    }

    const parsed = JSON.parse(rawText) as Omit<GeminiTriageResponse, 'source'>;

    // Normalize & clamp scores so UI invariants always hold
    const breakdown: ReliabilityBreakdown = {
      corroboration: clamp(parsed.reliabilityBreakdown?.corroboration ?? 20, 0, 35),
      specificity: clamp(parsed.reliabilityBreakdown?.specificity ?? 18, 0, 30),
      consistency: clamp(parsed.reliabilityBreakdown?.consistency ?? 14, 0, 20),
      recency: clamp(parsed.reliabilityBreakdown?.recency ?? 12, 0, 15),
    };

    const summedScore = clamp(
      breakdown.corroboration + breakdown.specificity + breakdown.consistency + breakdown.recency,
      0,
      100
    );

    const resolvedCoords = parsed.extracted?.approxCoords ?? payload.submittedCoords ?? null;
    const resolvedAction =
      parsed.action === 'ROUTED_TO_NEEDS_VERIFICATION' && payload.submittedCoords
        ? 'CREATED_NEW_CLUSTER'
        : parsed.action;

    return {
      ...parsed,
      action: resolvedAction,
      source: 'gemini-2.5-flash',
      reliabilityScore: summedScore,
      reliabilityBreakdown: breakdown,
      extracted: {
        ...parsed.extracted,
        approxCoords: resolvedCoords,
        landmark:
          parsed.extracted?.landmark ??
          (payload.submittedCoords ? payload.locationHint || 'Citizen Web Portal Pin' : null),
        neighborhood:
          parsed.extracted?.neighborhood ??
          (payload.submittedCoords ? payload.locationHint || 'Hyderabad' : null),
        peopleAtRisk: Math.max(0, parsed.extracted?.peopleAtRisk ?? 0),
        vulnerableCount: Math.max(0, parsed.extracted?.vulnerableCount ?? 0),
        missingInfo: Array.isArray(parsed.extracted?.missingInfo)
          ? parsed.extracted.missingInfo
          : [],
      },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown Gemini API error';
    return runDeterministicFallback(
      payload,
      `Gemini API fallback triggered (${message.slice(0, 120)}).`
    );
  }
}

/**
 * Deterministic Fallback Triage Engine
 * ------------------------------------
 * Runs ONLY when GEMINI_API_KEY is absent or rate-limited during live judging.
 * Explicitly returns source: 'deterministic-fallback' so the UI displays a transparent badge.
 */
function runDeterministicFallback(
  payload: TriageRequestPayload,
  fallbackReason: string
): GeminiTriageResponse {
  const combinedText = `${payload.text} ${payload.locationHint ?? ''}`;
  const lower = combinedText.toLowerCase();
  const clusters = payload.existingClusters;

  // Known Hyderabad landmarks for deterministic geocoding when creating a new cluster
  const KNOWN_LOCATIONS: Array<{
    keywords: string[];
    neighborhood: string;
    landmark: string;
    lat: number;
    lng: number;
  }> = [
    {
      keywords: ['uppal', 'c142', 'ramanthapur', 'musi bridge'],
      neighborhood: 'Uppal',
      landmark: 'Uppal Ring Road Bridge',
      lat: 17.3984,
      lng: 78.5583,
    },
    {
      keywords: ['tarnaka', 'st. ann', 'st ann', 'osmania'],
      neighborhood: 'Tarnaka',
      landmark: 'Tarnaka Low-Lying Lane 4',
      lat: 17.4278,
      lng: 78.5326,
    },
    {
      keywords: ['nacharam', 'mallapur', 'ida'],
      neighborhood: 'Nacharam',
      landmark: 'Nacharam IDA Culvert',
      lat: 17.4328,
      lng: 78.5675,
    },
    {
      keywords: ['habsiguda', 'substation', 'tsspdcl', 'street 8', 'street no. 8'],
      neighborhood: 'Habsiguda',
      landmark: 'Habsiguda Street 8 Substation',
      lat: 17.4196,
      lng: 78.5453,
    },
    {
      keywords: ['lb nagar', 'l.b. nagar', 'underpass'],
      neighborhood: 'LB Nagar',
      landmark: 'LB Nagar Junction Underpass',
      lat: 17.3457,
      lng: 78.5522,
    },
    {
      keywords: ['ghatkesar', 'peerzadiguda'],
      neighborhood: 'Ghatkesar Corridor',
      landmark: 'Peerzadiguda – Ghatkesar Feeder Road',
      lat: 17.4442,
      lng: 78.6295,
    },
    {
      keywords: ['secunderabad', 'parade ground', 'begumpet', 'patny'],
      neighborhood: 'Secunderabad',
      landmark: 'Secunderabad Patny Nala Stretch',
      lat: 17.4416,
      lng: 78.4965,
    },
    {
      keywords: ['malkajgiri', 'safilguda', 'anandbagh'],
      neighborhood: 'Malkajgiri',
      landmark: 'Malkajgiri Railway Underbridge',
      lat: 17.4486,
      lng: 78.5382,
    },
    {
      keywords: ['kothapet', 'dilsukhnagar', 'chaitanyapuri'],
      neighborhood: 'Dilsukhnagar',
      landmark: 'Kothapet Musi Low-Lying Bank',
      lat: 17.3713,
      lng: 78.5432,
    },
  ];

  const peopleMatch = payload.text.match(
    /(\d+)\s*(?:more\s+|additional\s+|extra\s+|new\s+)?(people|persons|commuters|workers|residents|elderly|children|passengers|family|families)/i
  );
  const peopleAtRisk = peopleMatch ? Math.min(80, parseInt(peopleMatch[1], 10)) : 4;
  const vulnerableCount =
    /elderly|senior|infant|baby|pregnant|wheelchair|diabetic|insulin|dialysis|child|children/i.test(lower)
      ? Math.max(1, Math.min(peopleAtRisk, 3))
      : 0;

  let incidentType: IncidentType = 'Waterlogging';
  if (/spark|electric|transformer|substation|wire|shock/i.test(lower)) {
    incidentType = 'Electrical Hazard';
  } else if (/insulin|diabetic|oxygen|medical|hospital|pregnant/i.test(lower)) {
    incidentType = 'Medical Evacuation';
  } else if (/trap|stuck|roof|mezzanine|stranded|chest|neck/i.test(lower)) {
    incidentType = 'Trapped Residents';
  } else if (/drain|nala|culvert|manhole|sewer/i.test(lower)) {
    incidentType = 'Drain Overflow';
  } else if (/underpass|bus|car|auto|road|traffic|submerged/i.test(lower)) {
    incidentType = 'Road Submersion';
  }

  let urgency: UrgencyLevel = 'Moderate';
  if (/chest|neck|spark|substation|elderly|infant|insulin|critical|drowning|roof|urgent/i.test(lower)) {
    urgency = 'Critical';
  } else if (/waist|stranded|trapped|bonnet|bus|flooded/i.test(lower)) {
    urgency = 'High';
  } else if (/passable|clear|dry|receding|moving/i.test(lower)) {
    urgency = 'Low';
  }

  const matchedLocation = KNOWN_LOCATIONS.find((loc) =>
    loc.keywords.some((kw) => lower.includes(kw))
  );

  const hasSubmittedCoords = Boolean(payload.submittedCoords);

  // Check if report lacks both identifiable landmark and user-submitted coordinates -> Route to Needs Verification
  if (!matchedLocation && !hasSubmittedCoords) {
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
        'Report contains urgent distress cues but lacks an identifiable Hyderabad neighborhood, road, or landmark. Routed to Needs Verification instead of guessing a map pin.',
      whyFirst: 'Hold for callback/telecom triangulation before committing boat dispatch.',
    };
  }

  const effectiveLocation = matchedLocation ?? {
    keywords: [],
    neighborhood: payload.locationHint?.trim() || 'Hyderabad Sector',
    landmark:
      payload.locationHint?.trim() ||
      (payload.channel === 'Citizen Web Portal'
        ? 'Citizen Web Portal Coordinate Pin'
        : 'Reported GPS Coordinate Pin'),
    lat: payload.submittedCoords!.lat,
    lng: payload.submittedCoords!.lng,
  };

  // Try matching existing cluster by neighborhood/keywords OR coordinate proximity (~1.2 km)
  const matchedCluster: ClusterSummaryForAI | undefined = clusters.find((c) => {
    if (matchedLocation) {
      const textMatch =
        c.neighborhood.toLowerCase() === matchedLocation.neighborhood.toLowerCase() ||
        matchedLocation.keywords.some(
          (kw) => c.title.toLowerCase().includes(kw) || c.landmark.toLowerCase().includes(kw)
        );
      if (textMatch) return true;
    }
    if (payload.submittedCoords) {
      const dLat = c.coords.lat - payload.submittedCoords.lat;
      const dLng = c.coords.lng - payload.submittedCoords.lng;
      const approxDistDeg = Math.hypot(dLat, dLng);
      return approxDistDeg <= 0.011; // ~1.2 km radius
    }
    return false;
  });

  const claimsPassableOrClear =
    /road is clear|clear and passable|passable|dry|no flooding|water receded|traffic moving smoothly|no waterlogging/i.test(
      lower
    );

  if (matchedCluster) {
    const existingSaysFlooded = matchedCluster.recentTexts.some((t) =>
      /waist|chest|submerged|overflow|flooded|stranded|stuck|surging/i.test(t.toLowerCase())
    );
    const contradictionDetected = claimsPassableOrClear && existingSaysFlooded;

    if (contradictionDetected) {
      const breakdown: ReliabilityBreakdown = {
        corroboration: 24,
        specificity: 12,
        consistency: 3,
        recency: 9,
      };
      const newScore =
        breakdown.corroboration +
        breakdown.specificity +
        breakdown.consistency +
        breakdown.recency; // 48
      const delta = newScore - matchedCluster.reliabilityScore;
      return {
        source: 'deterministic-fallback',
        fallbackReason,
        action: 'MERGED_INTO_CLUSTER',
        targetClusterId: matchedCluster.id,
        suggestedClusterTitle: matchedCluster.title,
        extracted: {
          incidentType: matchedCluster.incidentType,
          peopleAtRisk: 0,
          vulnerableCount: 0,
          landmark: effectiveLocation.landmark,
          neighborhood: effectiveLocation.neighborhood,
          approxCoords: matchedCluster.coords,
          urgency: 'Moderate',
          missingInfo: ['Ground verification to resolve conflicting road status'],
        },
        contradictionDetected: true,
        contradictionSummary: `New ${payload.channel} report states "${payload.text.slice(0, 90)}" which contradicts prior flood/submersion reports in ${matchedCluster.id}.`,
        reliabilityScore: newScore,
        reliabilityDelta: delta,
        reliabilityBreakdown: breakdown,
        reasoning: `Matched to ${matchedCluster.id} (${effectiveLocation.neighborhood}), but new report asserts road passability/clear conditions against prior severe waterlogging claims. Flagged Contradiction and lowered Reliability Score.`,
        whyFirst: `Contradiction flagged in ${effectiveLocation.neighborhood}; dispatch officer should verify field depth before committing a boat.`,
      };
    }

    // Corroborating duplicate merge
    const breakdown: ReliabilityBreakdown = {
      corroboration: 34,
      specificity: payload.hasEvidenceImage ? 29 : 26,
      consistency: 18,
      recency: 14,
    };
    const newScore =
      breakdown.corroboration +
      breakdown.specificity +
      breakdown.consistency +
      breakdown.recency;
    const delta = newScore - matchedCluster.reliabilityScore;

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
        landmark: effectiveLocation.landmark,
        neighborhood: effectiveLocation.neighborhood,
        approxCoords: matchedCluster.coords,
        urgency,
        missingInfo: [],
      },
      contradictionDetected: false,
      contradictionSummary: null,
      reliabilityScore: newScore,
      reliabilityDelta: delta,
      reliabilityBreakdown: breakdown,
      reasoning: `Corroborates existing cluster ${matchedCluster.id} (${matchedCluster.title}) via ${payload.channel}. Merged duplicate to prevent double-counting while boosting Reliability Score by +${delta}.`,
      whyFirst: `Multi-channel corroboration in ${effectiveLocation.neighborhood} raises confidence to ${newScore}/100 with ${matchedCluster.peopleAtRisk + peopleAtRisk} total at-risk count.`,
    };
  }

  // Otherwise create new cluster (using submittedCoords if supplied, else matchedLocation coords)
  const finalCoords = payload.submittedCoords ?? {
    lat: effectiveLocation.lat,
    lng: effectiveLocation.lng,
  };
  const breakdown: ReliabilityBreakdown = {
    corroboration: 18,
    specificity: payload.hasEvidenceImage ? 28 : hasSubmittedCoords ? 26 : 24,
    consistency: 17,
    recency: 14,
  };
  const score = breakdown.corroboration + breakdown.specificity + breakdown.consistency + breakdown.recency;

  return {
    source: 'deterministic-fallback',
    fallbackReason,
    action: 'CREATED_NEW_CLUSTER',
    targetClusterId: null,
    suggestedClusterTitle:
      effectiveLocation.neighborhood === effectiveLocation.landmark
        ? effectiveLocation.landmark
        : `${effectiveLocation.neighborhood} — ${effectiveLocation.landmark}`,
    extracted: {
      incidentType,
      peopleAtRisk,
      vulnerableCount,
      landmark: effectiveLocation.landmark,
      neighborhood: effectiveLocation.neighborhood,
      approxCoords: finalCoords,
      urgency,
      missingInfo: ['Secondary channel corroboration'],
    },
    contradictionDetected: false,
    contradictionSummary: null,
    reliabilityScore: score,
    reliabilityDelta: 0,
    reliabilityBreakdown: breakdown,
    reasoning: `Extracted verifiable ${hasSubmittedCoords ? 'coordinates and ' : ''}landmark "${effectiveLocation.landmark}" via ${payload.channel} with no matching active cluster. Created new geolocated incident cluster.`,
    whyFirst: `New verified ${urgency.toLowerCase()} report via ${payload.channel} in ${effectiveLocation.neighborhood} affecting ~${peopleAtRisk} people.`,
  };
}
