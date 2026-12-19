import {
  SEED_CLUSTERS,
  SEED_DECISION_LOG,
  SEED_UNITS,
  SEED_UNVERIFIED_REPORTS,
} from '../data/seedData.js';
import type {
  AIAnalysisStatus,
  ClusterStatus,
  Coordinates,
  GeminiTriageResponse,
  IncidentCluster,
  IntakeSubmissionRecord,
  PersistedFloodState,
  RawReport,
  ReportChannel,
  ReportVerificationStatus,
  UnverifiedReport,
} from '../types/flood.js';
import { computePriorityScore } from './triageLogic.js';
import { evaluateIncomingTrustSignals } from './trustVerification.js';

export interface ApplyTriageInput {
  channel: ReportChannel;
  text: string;
  reporterLabel?: string;
  locationHint?: string;
  peopleAffected?: number;
  specialAssistanceCount?: number;
  evidenceImage?: string;
  evidenceCaption?: string;
  evidenceHash?: string;
  resolvedUnverifiedId?: string;
  submittedCoords?: Coordinates;
  aiStatus?: AIAnalysisStatus;
}

export function formatNowIST(date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const hh = parts.find((p) => p.type === 'hour')?.value ?? '00';
    const mm = parts.find((p) => p.type === 'minute')?.value ?? '00';
    return `${hh}:${mm} IST`;
  } catch {
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    return `${hh}:${mm} IST`;
  }
}

export function createSeedState(): PersistedFloodState {
  return {
    clusters: SEED_CLUSTERS,
    unverifiedReports: SEED_UNVERIFIED_REPORTS,
    units: SEED_UNITS,
    decisionLog: SEED_DECISION_LOG,
    rejectedRecommendationClusterIds: [],
    intakeSubmissions: [],
    revision: 1,
    updatedAtISO: new Date().toISOString(),
  };
}

export function applyTriageToState(
  prev: PersistedFloodState,
  input: ApplyTriageInput,
  result: GeminiTriageResponse
): {
  nextState: PersistedFloodState;
  createdOrUpdatedClusterId: string | null;
  unverifiedId: string | null;
  submission: IntakeSubmissionRecord;
} {
  const now = new Date();
  const timestamp = formatNowIST(now);
  const nowISO = now.toISOString();

  const totalReports =
    prev.clusters.reduce((sum, c) => sum + c.reports.length, 0) +
    prev.unverifiedReports.length;
  const nextRptId = `RPT-${String(totalReports + 1).padStart(3, '0')}`;

  const rawContact = (input.reporterLabel ?? '').trim();
  const formattedSourceLabel = (() => {
    if (input.channel === 'Citizen Web Portal') {
      return rawContact ? `Citizen Web Portal (${rawContact})` : 'Citizen Web Portal';
    }
    return rawContact || `${input.channel} Live Intake`;
  })();

  const effectivePeopleExtracted = Math.max(
    result.extracted.peopleAtRisk,
    input.peopleAffected ?? 0
  );
  const effectiveVulnerableExtracted = Math.max(
    result.extracted.vulnerableCount,
    input.specialAssistanceCount ?? 0
  );

  const aiStatus: AIAnalysisStatus =
    input.aiStatus ??
    (result.source === 'deterministic-fallback' ? 'fallback' : 'completed');

  const matchedCluster =
    result.action === 'MERGED_INTO_CLUSTER' && result.targetClusterId
      ? prev.clusters.find((c) => c.id === result.targetClusterId) ?? null
      : null;

  const trustSignals = evaluateIncomingTrustSignals({
    prevState: prev,
    text: input.text,
    locationHint: input.locationHint,
    submittedCoords: input.submittedCoords,
    aiExtractedCoords: result.extracted.approxCoords,
    hasEvidenceImage: Boolean(input.evidenceImage),
    evidenceHash: input.evidenceHash,
    targetCluster: matchedCluster,
  });

  // Never treat GPS mismatch or unconfirmed location as verified map placement
  const shouldHoldLocationVerification =
    result.action === 'ROUTED_TO_NEEDS_VERIFICATION' ||
    (trustSignals.locationConsistency === 'Mismatch Flagged' && !matchedCluster);

  if (shouldHoldLocationVerification) {
    const nextUnvId = `UNV-${String(prev.unverifiedReports.length + 1).padStart(3, '0')}`;
    const combinedMissing = Array.from(
      new Set([
        ...result.extracted.missingInfo,
        ...(trustSignals.locationConsistency === 'Mismatch Flagged'
          ? ['Location / GPS coordinate mismatch requires manual confirmation']
          : []),
        ...(aiStatus === 'failed' ? ['Gemini AI unavailable — manual triage review needed'] : []),
      ])
    );

    const newUnverified: UnverifiedReport = {
      id: nextUnvId,
      channel: input.channel,
      text: input.text,
      timestamp,
      reporterLabel:
        input.channel === 'Citizen Web Portal'
          ? formattedSourceLabel
          : rawContact || `${input.channel} Citizen`,
      incidentType: result.extracted.incidentType,
      peopleAtRisk: effectivePeopleExtracted,
      urgency: result.extracted.urgency,
      missingInfo: combinedMissing,
      reasoning:
        trustSignals.locationConsistency === 'Mismatch Flagged'
          ? `${trustSignals.locationConsistencyNote} ${result.reasoning}`
          : result.reasoning,
      isSeeded: false,
      linkedClusterId: null,
      evidenceImage: input.evidenceImage,
      evidenceCaption: input.evidenceCaption,
      evidenceHash: input.evidenceHash,
      contactInfo: rawContact || undefined,
      landmarkInput: input.locationHint?.trim() || undefined,
      submittedCoords: input.submittedCoords,
      aiStatus,
      verificationStatus: 'Needs verification',
      trustSignals,
    };

    const submission: IntakeSubmissionRecord = {
      id: `SUB-${String((prev.intakeSubmissions?.length ?? 0) + 1).padStart(3, '0')}`,
      reportId: nextUnvId,
      channel: input.channel,
      sourceLabel: formattedSourceLabel,
      submittedAt: timestamp,
      submittedAtISO: nowISO,
      originalText: input.text,
      landmarkInput: input.locationHint?.trim() || undefined,
      peopleAffectedInput: input.peopleAffected,
      specialAssistanceInput: input.specialAssistanceCount,
      contactInfo: rawContact || undefined,
      submittedCoords: input.submittedCoords,
      evidenceImage: input.evidenceImage,
      evidenceCaption: input.evidenceCaption,
      evidenceHash: input.evidenceHash,
      aiStatus,
      triage: {
        ...result,
        extracted: {
          ...result.extracted,
          approxCoords: null,
          missingInfo: combinedMissing,
          peopleAtRisk: effectivePeopleExtracted,
          vulnerableCount: effectiveVulnerableExtracted,
        },
      },
      targetClusterId: null,
      unverifiedId: nextUnvId,
      verificationStatus: 'Needs verification',
      trustSignals,
      matchedClusterTitle: null,
    };

    const nextState: PersistedFloodState = {
      ...prev,
      unverifiedReports: input.resolvedUnverifiedId
        ? [
            newUnverified,
            ...prev.unverifiedReports.filter((u) => u.id !== input.resolvedUnverifiedId),
          ]
        : [newUnverified, ...prev.unverifiedReports],
      intakeSubmissions: [submission, ...(prev.intakeSubmissions ?? [])],
      revision: (prev.revision ?? 1) + 1,
      updatedAtISO: nowISO,
    };

    return {
      nextState,
      createdOrUpdatedClusterId: null,
      unverifiedId: nextUnvId,
      submission,
    };
  }

  const newReport: RawReport = {
    id: nextRptId,
    channel: input.channel,
    text: input.text,
    timestamp,
    reporterLabel: formattedSourceLabel,
    isSeeded: false,
    evidenceImage: input.evidenceImage,
    evidenceCaption: input.evidenceCaption,
    evidenceHash: input.evidenceHash,
    submittedCoords: input.submittedCoords,
    locationHint: input.locationHint?.trim() || undefined,
    locationConsistency: trustSignals.locationConsistency,
    similarityScore: trustSignals.similarityScore,
    similarReportIds: trustSignals.similarReportIds,
    coordinatedWarning: trustSignals.coordinatedWarning,
  };

  // Path 2: Duplicate or same-incident match -> Merge carefully without inflating corroboration on coordinated/repeated submissions
  if (matchedCluster) {
    const isCoordinatedOrRepeated =
      Boolean(trustSignals.coordinatedWarning) ||
      trustSignals.repeatedImageMatchIds.length > 0 ||
      trustSignals.locationConsistency === 'Mismatch Flagged';

    let finalClusterStatus: ClusterStatus = matchedCluster.status;
    let finalVerificationStatus: ReportVerificationStatus = 'Corroborated';

    const updatedClusters = prev.clusters.map((cluster) => {
      if (cluster.id !== matchedCluster.id) return cluster;

      const updatedReports = [newReport, ...cluster.reports];
      const updatedContradictions = result.contradictionDetected
        ? [
            {
              id: `CTR-${String(cluster.contradictions.length + 2).padStart(3, '0')}`,
              summary:
                result.contradictionSummary ??
                `Conflicting report ${nextRptId} vs existing reports in ${cluster.id}.`,
              reportAId: cluster.reports[0]?.id ?? 'PRIOR',
              reportBId: nextRptId,
              severity: 'high' as const,
            },
            ...cluster.contradictions,
          ]
        : cluster.contradictions;

      // Guard reliability breakdown: never inflate corroboration for coordinated/same-photo repeats or location mismatches
      const nextBreakdown = isCoordinatedOrRepeated
        ? {
            ...cluster.reliabilityBreakdown,
            consistency:
              trustSignals.locationConsistency === 'Mismatch Flagged'
                ? Math.min(cluster.reliabilityBreakdown.consistency, 10)
                : cluster.reliabilityBreakdown.consistency,
          }
        : result.reliabilityBreakdown;

      const nextReliabilityScore = isCoordinatedOrRepeated
        ? Math.max(
            0,
            Math.min(
              100,
              nextBreakdown.corroboration +
                nextBreakdown.specificity +
                nextBreakdown.consistency +
                nextBreakdown.recency
            )
          )
        : result.reliabilityScore;

      let nextStatus: ClusterStatus = cluster.status;
      if (updatedContradictions.length > 0 && cluster.status !== 'Approved / Dispatched') {
        nextStatus = 'Contradiction Flagged';
      } else if (isCoordinatedOrRepeated && cluster.status !== 'Approved / Dispatched') {
        nextStatus = 'Needs Verification';
      } else if (cluster.status !== 'Approved / Dispatched') {
        nextStatus = nextReliabilityScore >= 75 ? 'High Reliability' : 'Needs Verification';
      }
      finalClusterStatus = nextStatus;

      if (updatedContradictions.length > 0) {
        finalVerificationStatus = 'Contradictory information';
      } else if (isCoordinatedOrRepeated) {
        finalVerificationStatus = 'Needs verification';
      } else if (cluster.status === 'Approved / Dispatched') {
        finalVerificationStatus = 'Field verified';
      } else {
        finalVerificationStatus = 'Corroborated';
      }

      // Do not double-count peopleAtRisk for coordinated/identical copies or contradictory reports
      const updatedPeople =
        result.contradictionDetected || isCoordinatedOrRepeated
          ? cluster.peopleAtRisk
          : Math.max(
              cluster.peopleAtRisk,
              cluster.peopleAtRisk + Math.min(effectivePeopleExtracted, 10)
            );

      const updatedVulnerable =
        result.contradictionDetected || isCoordinatedOrRepeated
          ? cluster.vulnerableCount
          : Math.max(
              cluster.vulnerableCount,
              cluster.vulnerableCount + effectiveVulnerableExtracted
            );

      const nextPriority = computePriorityScore({
        urgency: result.extracted.urgency === 'Critical' ? 'Critical' : cluster.urgency,
        reliabilityScore: nextReliabilityScore,
        peopleAtRisk: updatedPeople,
        vulnerableCount: updatedVulnerable,
        contradictions: updatedContradictions,
      });

      const mergedMissing = [
        ...cluster.missingInfo,
        ...result.extracted.missingInfo,
        ...(trustSignals.coordinatedWarning ? [trustSignals.coordinatedWarning] : []),
        ...(trustSignals.locationConsistency === 'Mismatch Flagged'
          ? [trustSignals.locationConsistencyNote]
          : []),
      ];

      return {
        ...cluster,
        status: nextStatus,
        verificationStatus: finalVerificationStatus,
        trustSignals,
        reliabilityScore: nextReliabilityScore,
        reliabilityBreakdown: nextBreakdown,
        peopleAtRisk: updatedPeople,
        vulnerableCount: updatedVulnerable,
        priorityScore: nextPriority,
        contradictions: updatedContradictions,
        reports: updatedReports,
        whyFirst: isCoordinatedOrRepeated
          ? `${cluster.whyFirst} (Note: ${nextRptId} flagged for similarity/image/location verification — not counted as independent corroboration.)`
          : result.whyFirst || cluster.whyFirst,
        missingInfo: Array.from(new Set(mergedMissing)),
        updatedAt: timestamp,
      };
    });

    const submission: IntakeSubmissionRecord = {
      id: `SUB-${String((prev.intakeSubmissions?.length ?? 0) + 1).padStart(3, '0')}`,
      reportId: nextRptId,
      channel: input.channel,
      sourceLabel: formattedSourceLabel,
      submittedAt: timestamp,
      submittedAtISO: nowISO,
      originalText: input.text,
      landmarkInput: input.locationHint?.trim() || undefined,
      peopleAffectedInput: input.peopleAffected,
      specialAssistanceInput: input.specialAssistanceCount,
      contactInfo: rawContact || undefined,
      submittedCoords: input.submittedCoords,
      evidenceImage: input.evidenceImage,
      evidenceCaption: input.evidenceCaption,
      evidenceHash: input.evidenceHash,
      aiStatus,
      triage: {
        ...result,
        extracted: {
          ...result.extracted,
          peopleAtRisk: effectivePeopleExtracted,
          vulnerableCount: effectiveVulnerableExtracted,
        },
      },
      targetClusterId: matchedCluster.id,
      unverifiedId: null,
      verificationStatus:
        finalClusterStatus === 'Contradiction Flagged'
          ? 'Contradictory information'
          : finalVerificationStatus,
      trustSignals,
      matchedClusterTitle: matchedCluster.title,
    };

    const nextState: PersistedFloodState = {
      ...prev,
      clusters: updatedClusters,
      unverifiedReports: input.resolvedUnverifiedId
        ? prev.unverifiedReports.filter((u) => u.id !== input.resolvedUnverifiedId)
        : prev.unverifiedReports,
      rejectedRecommendationClusterIds: prev.rejectedRecommendationClusterIds.filter(
        (id) => id !== result.targetClusterId
      ),
      intakeSubmissions: [submission, ...(prev.intakeSubmissions ?? [])],
      revision: (prev.revision ?? 1) + 1,
      updatedAtISO: nowISO,
    };

    return {
      nextState,
      createdOrUpdatedClusterId: matchedCluster.id,
      unverifiedId: null,
      submission,
    };
  }

  // Path 3: Distinct geolocated incident -> Create new cluster
  const nextClusterId = `FLD-${String(prev.clusters.length + 1).padStart(3, '0')}`;
  const coords =
    result.extracted.approxCoords ??
    input.submittedCoords ?? { lat: 17.4126, lng: 78.541 };

  const hasCautionSignals =
    result.contradictionDetected ||
    Boolean(trustSignals.coordinatedWarning) ||
    trustSignals.repeatedImageMatchIds.length > 0 ||
    aiStatus === 'failed';

  const nextStatus: ClusterStatus = result.contradictionDetected
    ? 'Contradiction Flagged'
    : !hasCautionSignals && result.reliabilityScore >= 75
      ? 'High Reliability'
      : 'Needs Verification';

  const initialVerificationStatus: ReportVerificationStatus = result.contradictionDetected
    ? 'Contradictory information'
    : hasCautionSignals || nextStatus === 'Needs Verification'
      ? 'Needs verification'
      : 'New report';

  const newCluster: IncidentCluster = {
    id: nextClusterId,
    title:
      result.suggestedClusterTitle ||
      result.extracted.landmark ||
      input.locationHint?.trim() ||
      'New Flood Incident',
    neighborhood: result.extracted.neighborhood || 'Hyderabad',
    incidentType: result.extracted.incidentType,
    status: nextStatus,
    verificationStatus: initialVerificationStatus,
    trustSignals,
    reliabilityScore: result.reliabilityScore,
    reliabilityBreakdown: result.reliabilityBreakdown,
    urgency: result.extracted.urgency,
    priorityScore: computePriorityScore({
      urgency: result.extracted.urgency,
      reliabilityScore: result.reliabilityScore,
      peopleAtRisk: effectivePeopleExtracted,
      vulnerableCount: effectiveVulnerableExtracted,
      contradictions: result.contradictionDetected ? [1] : [],
    }),
    peopleAtRisk: effectivePeopleExtracted,
    vulnerableCount: effectiveVulnerableExtracted,
    coords,
    landmark:
      result.extracted.landmark || input.locationHint?.trim() || result.suggestedClusterTitle,
    missingInfo: Array.from(
      new Set([
        ...result.extracted.missingInfo,
        ...(trustSignals.coordinatedWarning ? [trustSignals.coordinatedWarning] : []),
      ])
    ),
    contradictions: result.contradictionDetected
      ? [
          {
            id: 'CTR-NEW',
            summary: result.contradictionSummary || 'Contradiction detected in intake.',
            reportAId: nextRptId,
            reportBId: nextRptId,
            severity: 'moderate',
          },
        ]
      : [],
    reports: [newReport],
    whyFirst: result.whyFirst,
    assignedUnitId: null,
    assignedUnitLabel: null,
    isSeeded: false,
    updatedAt: timestamp,
  };

  const submission: IntakeSubmissionRecord = {
    id: `SUB-${String((prev.intakeSubmissions?.length ?? 0) + 1).padStart(3, '0')}`,
    reportId: nextRptId,
    channel: input.channel,
    sourceLabel: formattedSourceLabel,
    submittedAt: timestamp,
    submittedAtISO: nowISO,
    originalText: input.text,
    landmarkInput: input.locationHint?.trim() || undefined,
    peopleAffectedInput: input.peopleAffected,
    specialAssistanceInput: input.specialAssistanceCount,
    contactInfo: rawContact || undefined,
    submittedCoords: input.submittedCoords,
    evidenceImage: input.evidenceImage,
    evidenceCaption: input.evidenceCaption,
    evidenceHash: input.evidenceHash,
    aiStatus,
    triage: {
      ...result,
      extracted: {
        ...result.extracted,
        peopleAtRisk: effectivePeopleExtracted,
        vulnerableCount: effectiveVulnerableExtracted,
      },
    },
    targetClusterId: nextClusterId,
    unverifiedId: null,
    verificationStatus: initialVerificationStatus,
    trustSignals,
    matchedClusterTitle: newCluster.title,
  };

  const nextState: PersistedFloodState = {
    ...prev,
    clusters: [newCluster, ...prev.clusters],
    unverifiedReports: input.resolvedUnverifiedId
      ? prev.unverifiedReports.filter((u) => u.id !== input.resolvedUnverifiedId)
      : prev.unverifiedReports,
    intakeSubmissions: [submission, ...(prev.intakeSubmissions ?? [])],
    revision: (prev.revision ?? 1) + 1,
    updatedAtISO: nowISO,
  };

  return {
    nextState,
    createdOrUpdatedClusterId: nextClusterId,
    unverifiedId: null,
    submission,
  };
}
