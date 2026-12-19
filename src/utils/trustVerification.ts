import type {
  Coordinates,
  IncidentCluster,
  LocationConsistencyStatus,
  PersistedFloodState,
  ReportVerificationStatus,
  TrustSignals,
} from '../types/flood.js';

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'near',
  'our',
  'are',
  'is',
  'in',
  'on',
  'at',
  'to',
  'of',
  'we',
  'my',
  'here',
  'please',
  'help',
  'water',
  'flood',
  'flooding',
]);

const KNOWN_ANCHORS: Array<{
  keywords: string[];
  label: string;
  lat: number;
  lng: number;
}> = [
  { keywords: ['uppal', 'c142', 'ramanthapur'], label: 'Uppal Bridge', lat: 17.3984, lng: 78.5583 },
  { keywords: ['tarnaka', 'st. ann', 'st ann', 'osmania'], label: 'Tarnaka', lat: 17.4278, lng: 78.5326 },
  { keywords: ['nacharam', 'mallapur', 'ida'], label: 'Nacharam', lat: 17.4328, lng: 78.5675 },
  { keywords: ['habsiguda', 'tsspdcl', 'substation'], label: 'Habsiguda', lat: 17.4196, lng: 78.5453 },
  { keywords: ['lb nagar', 'l.b. nagar'], label: 'LB Nagar', lat: 17.3457, lng: 78.5522 },
  { keywords: ['ghatkesar', 'peerzadiguda'], label: 'Ghatkesar Corridor', lat: 17.4442, lng: 78.6295 },
  { keywords: ['secunderabad', 'parade ground', 'begumpet', 'patny'], label: 'Secunderabad', lat: 17.4416, lng: 78.4965 },
  { keywords: ['malkajgiri', 'safilguda', 'anandbagh'], label: 'Malkajgiri', lat: 17.4486, lng: 78.5382 },
  { keywords: ['kothapet', 'dilsukhnagar', 'chaitanyapuri'], label: 'Kothapet / Dilsukhnagar', lat: 17.3713, lng: 78.5432 },
  { keywords: ['charminar', 'old city', 'falaknuma'], label: 'Old City', lat: 17.3616, lng: 78.4747 },
  { keywords: ['kukatpally', 'kphb', 'miyapur'], label: 'Kukatpally', lat: 17.4849, lng: 78.4138 },
  { keywords: ['madhapur', 'hitech', 'gachibowli', 'kondapur'], label: 'Hitech City / West', lat: 17.4435, lng: 78.3772 },
];

function tokenizeMeaningfulWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

export function computeTextSimilarityScore(a: string, b: string): number {
  const wordsA = tokenizeMeaningfulWords(a);
  const wordsB = tokenizeMeaningfulWords(b);
  if (wordsA.length === 0 || wordsB.length === 0) return 0;

  const setA = new Set(wordsA);
  const setB = new Set(wordsB);
  let intersect = 0;
  setA.forEach((w) => {
    if (setB.has(w)) intersect += 1;
  });
  const union = setA.size + setB.size - intersect;
  const unigramJaccard = union > 0 ? intersect / union : 0;

  // Check bigram phrase similarity to catch copy-pasted coordinated templates
  const bigramsA = new Set<string>();
  const bigramsB = new Set<string>();
  for (let i = 0; i < wordsA.length - 1; i++) bigramsA.add(`${wordsA[i]} ${wordsA[i + 1]}`);
  for (let i = 0; i < wordsB.length - 1; i++) bigramsB.add(`${wordsB[i]} ${wordsB[i + 1]}`);

  let biIntersect = 0;
  bigramsA.forEach((bg) => {
    if (bigramsB.has(bg)) biIntersect += 1;
  });
  const biUnion = bigramsA.size + bigramsB.size - biIntersect;
  const bigramJaccard = biUnion > 0 ? biIntersect / biUnion : unigramJaccard;

  return Math.round((unigramJaccard * 0.45 + bigramJaccard * 0.55) * 100);
}

export function haversineKm(a: Coordinates, b: Coordinates): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

export function checkLocationConsistency(
  locationHint: string | undefined,
  text: string,
  submittedCoords: Coordinates | undefined,
  aiExtractedCoords: Coordinates | null | undefined
): { status: LocationConsistencyStatus; note: string } {
  const combined = `${locationHint ?? ''} ${text}`.toLowerCase();
  const matchedAnchor = KNOWN_ANCHORS.find((a) => a.keywords.some((k) => combined.includes(k)));
  const coordsToCheck = submittedCoords ?? aiExtractedCoords ?? undefined;

  if (submittedCoords && matchedAnchor) {
    const km = haversineKm(submittedCoords, matchedAnchor);
    if (km > 4.5) {
      return {
        status: 'Mismatch Flagged',
        note: `GPS pin is ~${km.toFixed(1)} km from claimed landmark (${matchedAnchor.label}). Officers should verify true location before dispatch; GPS indicates sender device location, not flood proof.`,
      };
    }
    return {
      status: 'Matched',
      note: `GPS coordinates align (~${km.toFixed(1)} km) with claimed area (${matchedAnchor.label}). Note: GPS shows reporter position, not independent confirmation of flooding.`,
    };
  }

  if (submittedCoords && locationHint?.trim()) {
    return {
      status: 'Matched',
      note: `Reporter supplied both landmark ("${locationHint.trim()}") and device GPS. Treat coordinates as reporter-supplied claim pending review.`,
    };
  }

  if (submittedCoords) {
    return {
      status: 'Coords Only',
      note: 'Device GPS shared without street/landmark text. Cannot verify flood conditions from GPS alone.',
    };
  }

  if (locationHint?.trim() || (matchedAnchor && coordsToCheck)) {
    return {
      status: 'Landmark Only',
      note: 'Claimed landmark/area provided without device GPS coordinates.',
    };
  }

  return {
    status: 'Missing Location',
    note: 'No verifiable landmark or GPS coordinates provided. Held for officer callback/verification before mapping.',
  };
}

export function evaluateIncomingTrustSignals(params: {
  prevState: PersistedFloodState;
  text: string;
  locationHint?: string;
  submittedCoords?: Coordinates;
  aiExtractedCoords?: Coordinates | null;
  hasEvidenceImage?: boolean;
  evidenceHash?: string;
  targetCluster?: IncidentCluster | null;
}): TrustSignals {
  const {
    prevState,
    text,
    locationHint,
    submittedCoords,
    aiExtractedCoords,
    hasEvidenceImage,
    evidenceHash,
    targetCluster,
  } = params;

  const historicalCorpus: Array<{ id: string; text: string; evidenceHash?: string }> = [];

  for (const cluster of prevState.clusters) {
    for (const r of cluster.reports) {
      historicalCorpus.push({ id: r.id, text: r.text, evidenceHash: r.evidenceHash });
    }
  }
  for (const unv of prevState.unverifiedReports) {
    historicalCorpus.push({ id: unv.id, text: unv.text, evidenceHash: unv.evidenceHash });
  }
  for (const sub of prevState.intakeSubmissions ?? []) {
    if (!historicalCorpus.some((x) => x.id === sub.reportId)) {
      historicalCorpus.push({
        id: sub.reportId,
        text: sub.originalText,
        evidenceHash: sub.evidenceHash,
      });
    }
  }

  let maxSimilarity = 0;
  const similarReportIds: string[] = [];
  const repeatedImageMatchIds: string[] = [];

  for (const item of historicalCorpus) {
    const sim = computeTextSimilarityScore(text, item.text);
    if (sim > maxSimilarity) maxSimilarity = sim;
    if (sim >= 58) {
      similarReportIds.push(item.id);
    }
    if (evidenceHash && item.evidenceHash && item.evidenceHash === evidenceHash) {
      repeatedImageMatchIds.push(item.id);
    }
  }

  const coordinatedWarning =
    maxSimilarity >= 65 && similarReportIds.length > 0
      ? `Wording closely matches existing submission(s) (${similarReportIds.slice(0, 3).join(', ')}; ${maxSimilarity}% similarity). Do not count automatically as independent corroboration.`
      : null;

  const evidenceCheckNote = !hasEvidenceImage
    ? 'No photo attached.'
    : repeatedImageMatchIds.length > 0
      ? `Photo bytes match earlier report(s): ${repeatedImageMatchIds.slice(0, 3).join(', ')}. Check for reused or forwarded media before treating as independent proof.`
      : 'Photo attached (unique hash in current session; automated image checks cannot prove real-world flood authenticity).';

  const locCheck = checkLocationConsistency(
    locationHint,
    text,
    submittedCoords,
    aiExtractedCoords
  );

  // Estimate genuinely independent observations on target cluster
  let independentCount = 1;
  if (targetCluster) {
    const existingIndependent =
      targetCluster.trustSignals?.independentObservationCount ??
      Math.max(1, targetCluster.reports.length);
    const isCoordinatedOrSamePhoto =
      Boolean(coordinatedWarning) || repeatedImageMatchIds.length > 0;
    independentCount = isCoordinatedOrSamePhoto
      ? existingIndependent
      : existingIndependent + 1;
  }

  return {
    similarityScore: maxSimilarity,
    similarReportIds: similarReportIds.slice(0, 5),
    coordinatedWarning,
    independentObservationCount: independentCount,
    locationConsistency: locCheck.status,
    locationConsistencyNote: locCheck.note,
    repeatedImageMatchIds: repeatedImageMatchIds.slice(0, 5),
    evidenceCheckNote,
  };
}

export function deriveClusterVerificationStatus(
  cluster: IncidentCluster
): ReportVerificationStatus {
  if (cluster.verificationStatus) return cluster.verificationStatus;
  if (cluster.isFalseReport) return 'Marked false after review';
  if (cluster.isClosed) return 'Closed after officer review';
  if (cluster.contradictions.length > 0 || cluster.status === 'Contradiction Flagged') {
    return 'Contradictory information';
  }
  if (cluster.status === 'Approved / Dispatched') return 'Field verified';
  if (cluster.status === 'Needs Verification') return 'Needs verification';
  if (cluster.reports.length > 1 && cluster.status === 'High Reliability') {
    return 'Corroborated';
  }
  return 'New report';
}
