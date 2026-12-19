import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  SEED_CLUSTERS,
  SEED_DECISION_LOG,
  SEED_UNITS,
  SEED_UNVERIFIED_REPORTS,
} from '../data/seedData';
import type {
  ClusterStatus,
  Coordinates,
  DecisionLogEntry,
  GeminiTriageResponse,
  IncidentCluster,
  RawReport,
  ReportChannel,
  RescueUnit,
  UnverifiedReport,
} from '../types/flood';
import { computePriorityScore } from '../utils/triageLogic';

const STORAGE_KEY = 'flood_night_state_v2';

interface PersistedState {
  clusters: IncidentCluster[];
  unverifiedReports: UnverifiedReport[];
  units: RescueUnit[];
  decisionLog: DecisionLogEntry[];
  rejectedRecommendationClusterIds: string[];
}

interface ApplyTriageExtras {
  evidenceImage?: string;
  evidenceCaption?: string;
  resolvedUnverifiedId?: string;
  submittedCoords?: Coordinates;
}

interface FloodContextValue {
  clusters: IncidentCluster[];
  sortedClusters: IncidentCluster[];
  unverifiedReports: UnverifiedReport[];
  units: RescueUnit[];
  decisionLog: DecisionLogEntry[];
  rejectedRecommendationClusterIds: string[];
  selectedClusterId: string | null;
  setSelectedClusterId: (id: string | null) => void;
  applyTriageResult: (
    channel: ReportChannel,
    text: string,
    reporterLabel: string,
    result: GeminiTriageResponse,
    extras?: ApplyTriageExtras
  ) => { createdOrUpdatedClusterId: string | null; unverifiedId: string | null };
  approveDispatch: (clusterId: string, unitId: string, note?: string) => void;
  rejectRecommendation: (clusterId: string, note?: string) => void;
  reassignUnit: (unitId: string, toClusterId: string, note?: string) => void;
  requestVerification: (clusterId: string, note?: string) => void;
  resolveContradiction: (
    clusterId: string,
    resolution: 'confirm-flooded' | 'confirm-clear',
    note?: string
  ) => void;
  resetDemoData: () => void;
}

const FloodContext = createContext<FloodContextValue | null>(null);

function formatNowIST(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm} IST`;
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('flood_night_state_v1');
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (
        Array.isArray(parsed.clusters) &&
        Array.isArray(parsed.unverifiedReports) &&
        Array.isArray(parsed.units) &&
        Array.isArray(parsed.decisionLog)
      ) {
        return {
          clusters: parsed.clusters,
          unverifiedReports: parsed.unverifiedReports,
          units: parsed.units,
          decisionLog: parsed.decisionLog,
          rejectedRecommendationClusterIds: Array.isArray(
            parsed.rejectedRecommendationClusterIds
          )
            ? parsed.rejectedRecommendationClusterIds
            : [],
        };
      }
    }
  } catch {
    // Ignore corrupted storage and restore clean seed
  }
  return {
    clusters: SEED_CLUSTERS,
    unverifiedReports: SEED_UNVERIFIED_REPORTS,
    units: SEED_UNITS,
    decisionLog: SEED_DECISION_LOG,
    rejectedRecommendationClusterIds: [],
  };
}

export const FloodProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedState>(() => loadInitialState());
  const [selectedClusterId, setSelectedClusterId] = useState<string | null>(
    () => state.clusters[0]?.id ?? null
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  const sortedClusters = useMemo(() => {
    return [...state.clusters].sort((a, b) => {
      if (a.status === 'Approved / Dispatched' && b.status !== 'Approved / Dispatched') return 1;
      if (b.status === 'Approved / Dispatched' && a.status !== 'Approved / Dispatched') return -1;
      return b.priorityScore - a.priorityScore;
    });
  }, [state.clusters]);

  const applyTriageResult = (
    channel: ReportChannel,
    text: string,
    reporterLabel: string,
    result: GeminiTriageResponse,
    extras?: ApplyTriageExtras
  ) => {
    const timestamp = formatNowIST();
    let createdOrUpdatedClusterId: string | null = null;
    let unverifiedId: string | null = null;

    setState((prev) => {
      const totalReports =
        prev.clusters.reduce((sum, c) => sum + c.reports.length, 0) +
        prev.unverifiedReports.length;
      const nextRptId = `RPT-${String(totalReports + 1).padStart(3, '0')}`;

      const formattedSourceLabel = (() => {
        const trimmed = reporterLabel.trim();
        if (channel === 'Citizen Web Portal') {
          return trimmed ? `Citizen Web Portal (${trimmed})` : 'Citizen Web Portal';
        }
        return trimmed || `${channel} Live Intake`;
      })();

      if (result.action === 'ROUTED_TO_NEEDS_VERIFICATION') {
        const nextUnvId = `UNV-${String(prev.unverifiedReports.length + 1).padStart(3, '0')}`;
        unverifiedId = nextUnvId;
        const newUnverified: UnverifiedReport = {
          id: nextUnvId,
          channel,
          text,
          timestamp,
          reporterLabel:
            channel === 'Citizen Web Portal'
              ? formattedSourceLabel
              : reporterLabel.trim() || `${channel} Citizen`,
          incidentType: result.extracted.incidentType,
          peopleAtRisk: result.extracted.peopleAtRisk,
          urgency: result.extracted.urgency,
          missingInfo: result.extracted.missingInfo,
          reasoning: result.reasoning,
          isSeeded: false,
          linkedClusterId: null,
          evidenceImage: extras?.evidenceImage,
          evidenceCaption: extras?.evidenceCaption,
        };
        return {
          ...prev,
          unverifiedReports: extras?.resolvedUnverifiedId
            ? [
                newUnverified,
                ...prev.unverifiedReports.filter((u) => u.id !== extras.resolvedUnverifiedId),
              ]
            : [newUnverified, ...prev.unverifiedReports],
        };
      }

      const newReport: RawReport = {
        id: nextRptId,
        channel,
        text,
        timestamp,
        reporterLabel: formattedSourceLabel,
        isSeeded: false,
        evidenceImage: extras?.evidenceImage,
        evidenceCaption: extras?.evidenceCaption,
      };

      if (result.action === 'MERGED_INTO_CLUSTER' && result.targetClusterId) {
        const targetExists = prev.clusters.some((c) => c.id === result.targetClusterId);
        if (targetExists) {
          createdOrUpdatedClusterId = result.targetClusterId;
          const updatedClusters = prev.clusters.map((cluster) => {
            if (cluster.id !== result.targetClusterId) return cluster;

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

            let nextStatus: ClusterStatus = cluster.status;
            if (updatedContradictions.length > 0 && cluster.status !== 'Approved / Dispatched') {
              nextStatus = 'Contradiction Flagged';
            } else if (cluster.status !== 'Approved / Dispatched') {
              nextStatus =
                result.reliabilityScore >= 75 ? 'High Reliability' : 'Needs Verification';
            }

            const updatedPeople = result.contradictionDetected
              ? cluster.peopleAtRisk
              : Math.max(
                  cluster.peopleAtRisk,
                  cluster.peopleAtRisk + Math.min(result.extracted.peopleAtRisk, 10)
                );

            const updatedVulnerable = Math.max(
              cluster.vulnerableCount,
              cluster.vulnerableCount + result.extracted.vulnerableCount
            );

            const nextPriority = computePriorityScore({
              urgency: result.extracted.urgency === 'Critical' ? 'Critical' : cluster.urgency,
              reliabilityScore: result.reliabilityScore,
              peopleAtRisk: updatedPeople,
              vulnerableCount: updatedVulnerable,
              contradictions: updatedContradictions,
            });

            return {
              ...cluster,
              status: nextStatus,
              reliabilityScore: result.reliabilityScore,
              reliabilityBreakdown: result.reliabilityBreakdown,
              peopleAtRisk: updatedPeople,
              vulnerableCount: updatedVulnerable,
              priorityScore: nextPriority,
              contradictions: updatedContradictions,
              reports: updatedReports,
              whyFirst: result.whyFirst || cluster.whyFirst,
              missingInfo:
                result.extracted.missingInfo.length > 0
                  ? Array.from(new Set([...cluster.missingInfo, ...result.extracted.missingInfo]))
                  : cluster.missingInfo,
              updatedAt: timestamp,
            };
          });

          return {
            ...prev,
            clusters: updatedClusters,
            unverifiedReports: extras?.resolvedUnverifiedId
              ? prev.unverifiedReports.filter((u) => u.id !== extras.resolvedUnverifiedId)
              : prev.unverifiedReports,
            rejectedRecommendationClusterIds: prev.rejectedRecommendationClusterIds.filter(
              (id) => id !== result.targetClusterId
            ),
          };
        }
      }

      const nextClusterId = `FLD-${String(prev.clusters.length + 1).padStart(3, '0')}`;
      createdOrUpdatedClusterId = nextClusterId;

      const coords =
        result.extracted.approxCoords ??
        extras?.submittedCoords ?? { lat: 17.4126, lng: 78.541 };
      const nextStatus: ClusterStatus = result.contradictionDetected
        ? 'Contradiction Flagged'
        : result.reliabilityScore >= 75
          ? 'High Reliability'
          : 'Needs Verification';

      const newCluster: IncidentCluster = {
        id: nextClusterId,
        title: result.suggestedClusterTitle || result.extracted.landmark || 'New Flood Incident',
        neighborhood: result.extracted.neighborhood || 'Hyderabad',
        incidentType: result.extracted.incidentType,
        status: nextStatus,
        reliabilityScore: result.reliabilityScore,
        reliabilityBreakdown: result.reliabilityBreakdown,
        urgency: result.extracted.urgency,
        priorityScore: computePriorityScore({
          urgency: result.extracted.urgency,
          reliabilityScore: result.reliabilityScore,
          peopleAtRisk: result.extracted.peopleAtRisk,
          vulnerableCount: result.extracted.vulnerableCount,
          contradictions: result.contradictionDetected ? [1] : [],
        }),
        peopleAtRisk: result.extracted.peopleAtRisk,
        vulnerableCount: result.extracted.vulnerableCount,
        coords,
        landmark: result.extracted.landmark || result.suggestedClusterTitle,
        missingInfo: result.extracted.missingInfo,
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

      return {
        ...prev,
        clusters: [newCluster, ...prev.clusters],
        unverifiedReports: extras?.resolvedUnverifiedId
          ? prev.unverifiedReports.filter((u) => u.id !== extras.resolvedUnverifiedId)
          : prev.unverifiedReports,
      };
    });

    if (createdOrUpdatedClusterId) {
      setSelectedClusterId(createdOrUpdatedClusterId);
    }

    return { createdOrUpdatedClusterId, unverifiedId };
  };

  const approveDispatch = (clusterId: string, unitId: string, note?: string) => {
    const timestamp = formatNowIST();
    setState((prev) => {
      const unit = prev.units.find((u) => u.id === unitId);
      const cluster = prev.clusters.find((c) => c.id === clusterId);
      if (!unit || !cluster) return prev;

      const updatedUnits = prev.units.map((u) =>
        u.id === unitId ? { ...u, status: 'Dispatched' as const, assignedClusterId: clusterId } : u
      );

      const updatedClusters = prev.clusters.map((c) =>
        c.id === clusterId
          ? {
              ...c,
              status: 'Approved / Dispatched' as const,
              assignedUnitId: unit.id,
              assignedUnitLabel: unit.name,
              updatedAt: timestamp,
            }
          : c
      );

      const logEntry: DecisionLogEntry = {
        id: `LOG-${String(prev.decisionLog.length + 1).padStart(3, '0')}`,
        timestamp,
        officerAction: 'Approved Dispatch',
        clusterId: cluster.id,
        clusterTitle: cluster.title,
        unitId: unit.id,
        unitName: unit.name,
        note: note?.trim() || `Officer approved ${unit.name} deployment to ${cluster.neighborhood}.`,
      };

      return {
        ...prev,
        units: updatedUnits,
        clusters: updatedClusters,
        decisionLog: [logEntry, ...prev.decisionLog],
        rejectedRecommendationClusterIds: prev.rejectedRecommendationClusterIds.filter(
          (id) => id !== clusterId
        ),
      };
    });
  };

  const rejectRecommendation = (clusterId: string, note?: string) => {
    const timestamp = formatNowIST();
    setState((prev) => {
      const cluster = prev.clusters.find((c) => c.id === clusterId);
      if (!cluster) return prev;

      const logEntry: DecisionLogEntry = {
        id: `LOG-${String(prev.decisionLog.length + 1).padStart(3, '0')}`,
        timestamp,
        officerAction: 'Rejected Recommendation',
        clusterId: cluster.id,
        clusterTitle: cluster.title,
        note:
          note?.trim() ||
          `Officer declined AI recommendation for ${cluster.neighborhood}; resource kept available for alternative ward.`,
      };

      return {
        ...prev,
        rejectedRecommendationClusterIds: Array.from(
          new Set([...prev.rejectedRecommendationClusterIds, clusterId])
        ),
        decisionLog: [logEntry, ...prev.decisionLog],
      };
    });
  };

  const reassignUnit = (unitId: string, toClusterId: string, note?: string) => {
    const timestamp = formatNowIST();
    setState((prev) => {
      const unit = prev.units.find((u) => u.id === unitId);
      const toCluster = prev.clusters.find((c) => c.id === toClusterId);
      if (!unit || !toCluster) return prev;

      const updatedUnits = prev.units.map((u) =>
        u.id === unitId
          ? { ...u, status: 'Dispatched' as const, assignedClusterId: toClusterId }
          : u
      );

      const updatedClusters = prev.clusters.map((c) => {
        if (c.assignedUnitId === unitId && c.id !== toClusterId) {
          const revertedStatus: ClusterStatus =
            c.contradictions.length > 0
              ? 'Contradiction Flagged'
              : c.reliabilityScore >= 75
                ? 'High Reliability'
                : 'Needs Verification';
          return {
            ...c,
            status: revertedStatus,
            assignedUnitId: null,
            assignedUnitLabel: null,
            updatedAt: timestamp,
          };
        }
        if (c.id === toClusterId) {
          return {
            ...c,
            status: 'Approved / Dispatched' as const,
            assignedUnitId: unit.id,
            assignedUnitLabel: unit.name,
            updatedAt: timestamp,
          };
        }
        return c;
      });

      const logEntry: DecisionLogEntry = {
        id: `LOG-${String(prev.decisionLog.length + 1).padStart(3, '0')}`,
        timestamp,
        officerAction: 'Reassigned Resource',
        clusterId: toCluster.id,
        clusterTitle: toCluster.title,
        unitId: unit.id,
        unitName: unit.name,
        note:
          note?.trim() ||
          `Reassigned ${unit.name} to ${toCluster.title} (${toCluster.neighborhood}).`,
      };

      return {
        ...prev,
        units: updatedUnits,
        clusters: updatedClusters,
        decisionLog: [logEntry, ...prev.decisionLog],
        rejectedRecommendationClusterIds: prev.rejectedRecommendationClusterIds.filter(
          (id) => id !== toClusterId
        ),
      };
    });
  };

  const requestVerification = (clusterId: string, note?: string) => {
    const timestamp = formatNowIST();
    setState((prev) => {
      const cluster = prev.clusters.find((c) => c.id === clusterId);
      if (!cluster) return prev;

      const verificationNote =
        note?.trim() || 'Field patrol / GHMC ward desk requested to confirm water depth & access.';

      const updatedClusters = prev.clusters.map((c) => {
        if (c.id !== clusterId) return c;
        return {
          ...c,
          status:
            c.contradictions.length > 0
              ? ('Contradiction Flagged' as const)
              : ('Needs Verification' as const),
          missingInfo: Array.from(new Set([...c.missingInfo, verificationNote])),
          updatedAt: timestamp,
        };
      });

      const logEntry: DecisionLogEntry = {
        id: `LOG-${String(prev.decisionLog.length + 1).padStart(3, '0')}`,
        timestamp,
        officerAction: 'Requested Verification',
        clusterId: cluster.id,
        clusterTitle: cluster.title,
        note: verificationNote,
      };

      return {
        ...prev,
        clusters: updatedClusters,
        decisionLog: [logEntry, ...prev.decisionLog],
      };
    });
  };

  const resolveContradiction = (
    clusterId: string,
    resolution: 'confirm-flooded' | 'confirm-clear',
    note?: string
  ) => {
    const timestamp = formatNowIST();
    setState((prev) => {
      const cluster = prev.clusters.find((c) => c.id === clusterId);
      if (!cluster) return prev;

      const updatedConsistency = resolution === 'confirm-flooded' ? 16 : 14;
      const updatedBreakdown = {
        ...cluster.reliabilityBreakdown,
        consistency: updatedConsistency,
      };
      const updatedScore = Math.max(
        0,
        Math.min(
          100,
          updatedBreakdown.corroboration +
            updatedBreakdown.specificity +
            updatedBreakdown.consistency +
            updatedBreakdown.recency
        )
      );

      const nextStatus: ClusterStatus =
        cluster.status === 'Approved / Dispatched'
          ? 'Approved / Dispatched'
          : resolution === 'confirm-flooded' && updatedScore >= 75
            ? 'High Reliability'
            : 'Needs Verification';

      const nextUrgency = resolution === 'confirm-clear' ? 'Low' : cluster.urgency;
      const nextPriority = computePriorityScore({
        urgency: nextUrgency,
        reliabilityScore: updatedScore,
        peopleAtRisk: resolution === 'confirm-clear' ? 0 : cluster.peopleAtRisk,
        vulnerableCount: resolution === 'confirm-clear' ? 0 : cluster.vulnerableCount,
        contradictions: [],
      });

      const resolvedNote =
        note?.trim() ||
        (resolution === 'confirm-flooded'
          ? `Field desk verified interior flooding at ${cluster.neighborhood}; contradiction cleared for dispatch consideration.`
          : `Field desk verified corridor passable at ${cluster.neighborhood}; downgraded priority.`);

      const updatedClusters = prev.clusters.map((c) =>
        c.id === clusterId
          ? {
              ...c,
              status: nextStatus,
              urgency: nextUrgency,
              reliabilityScore: updatedScore,
              reliabilityBreakdown: updatedBreakdown,
              priorityScore: nextPriority,
              contradictions: [],
              missingInfo: c.missingInfo.filter(
                (m) => !m.toLowerCase().includes('verification') && !m.toLowerCase().includes('water depth')
              ),
              whyFirst: resolvedNote,
              updatedAt: timestamp,
            }
          : c
      );

      const logEntry: DecisionLogEntry = {
        id: `LOG-${String(prev.decisionLog.length + 1).padStart(3, '0')}`,
        timestamp,
        officerAction: 'Resolved Contradiction',
        clusterId: cluster.id,
        clusterTitle: cluster.title,
        note: resolvedNote,
      };

      return {
        ...prev,
        clusters: updatedClusters,
        decisionLog: [logEntry, ...prev.decisionLog],
      };
    });
  };

  const resetDemoData = () => {
    const fresh: PersistedState = {
      clusters: SEED_CLUSTERS,
      unverifiedReports: SEED_UNVERIFIED_REPORTS,
      units: SEED_UNITS,
      decisionLog: SEED_DECISION_LOG,
      rejectedRecommendationClusterIds: [],
    };
    setState(fresh);
    setSelectedClusterId(SEED_CLUSTERS[0]?.id ?? null);
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem('flood_night_state_v1');
    } catch {
      // Ignore
    }
  };

  return (
    <FloodContext.Provider
      value={{
        clusters: state.clusters,
        sortedClusters,
        unverifiedReports: state.unverifiedReports,
        units: state.units,
        decisionLog: state.decisionLog,
        rejectedRecommendationClusterIds: state.rejectedRecommendationClusterIds,
        selectedClusterId,
        setSelectedClusterId,
        applyTriageResult,
        approveDispatch,
        rejectRecommendation,
        reassignUnit,
        requestVerification,
        resolveContradiction,
        resetDemoData,
      }}
    >
      {children}
    </FloodContext.Provider>
  );
};

export function useFlood(): FloodContextValue {
  const ctx = useContext(FloodContext);
  if (!ctx) {
    throw new Error('useFlood must be used inside FloodProvider');
  }
  return ctx;
}
