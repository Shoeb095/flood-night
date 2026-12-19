import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  ClusterStatus,
  Coordinates,
  DecisionLogEntry,
  GeminiTriageResponse,
  IncidentCluster,
  IntakeSubmissionRecord,
  PersistedFloodState,
  PersistenceInfo,
  ReportChannel,
  ReportVerificationStatus,
  RescueUnit,
  UnverifiedReport,
} from '../types/flood';
import { applyTriageToState, createSeedState, formatNowIST } from '../utils/stateTransitions';
import {
  clearPendingLocalSubmissions,
  FLOOD_STATE_STORAGE_KEY,
  loadStoredFloodState,
  normalizePersistedFloodState,
  readPendingLocalSubmissions,
  saveStoredFloodState,
  sortIntakeSubmissionsNewestFirst,
} from '../utils/localCitizenFallback';
import { computePriorityScore } from '../utils/triageLogic';
import { deriveClusterVerificationStatus } from '../utils/trustVerification';

export interface ApplyTriageExtras {
  locationHint?: string;
  peopleAffected?: number;
  specialAssistanceCount?: number;
  evidenceImage?: string;
  evidenceCaption?: string;
  resolvedUnverifiedId?: string;
  submittedCoords?: Coordinates;
}

export interface CitizenSubmissionPayload {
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
}

export type ApiEngineStatus = 'checking' | 'gemini' | 'fallback' | 'offline';

interface FloodContextValue {
  actorName: string;
  clusters: IncidentCluster[];
  sortedClusters: IncidentCluster[];
  unverifiedReports: UnverifiedReport[];
  units: RescueUnit[];
  decisionLog: DecisionLogEntry[];
  rejectedRecommendationClusterIds: string[];
  intakeSubmissions: IntakeSubmissionRecord[];
  persistenceInfo: PersistenceInfo;
  apiEngineState: ApiEngineStatus;
  activeGeminiModel: string;
  refreshApiHealth: () => Promise<void>;
  reportEngineState: (status: ApiEngineStatus, modelName?: string) => void;
  isSyncing: boolean;
  lastSyncError: string | null;
  selectedClusterId: string | null;
  setSelectedClusterId: (id: string | null) => void;
  refreshSharedState: () => Promise<void>;
  applyTriageResult: (
    channel: ReportChannel,
    text: string,
    reporterLabel: string,
    result: GeminiTriageResponse,
    extras?: ApplyTriageExtras
  ) => {
    createdOrUpdatedClusterId: string | null;
    unverifiedId: string | null;
    submission: IntakeSubmissionRecord;
  };
  approveDispatch: (clusterId: string, unitId: string, note?: string) => void;
  rejectRecommendation: (clusterId: string, note?: string) => void;
  reassignUnit: (unitId: string, toClusterId: string, note?: string) => void;
  requestVerification: (clusterId: string, note?: string) => void;
  resolveContradiction: (
    clusterId: string,
    resolution: 'confirm-flooded' | 'confirm-clear',
    note?: string
  ) => void;
  markClusterCorroborated: (clusterId: string, reason?: string) => void;
  requestMoreInfoForCluster: (clusterId: string, reason: string) => void;
  sendClusterForFieldVerification: (clusterId: string, reason?: string) => void;
  mergeRelatedClusters: (sourceClusterId: string, targetClusterId: string, reason?: string) => void;
  markClusterFalse: (clusterId: string, mandatoryReason: string) => boolean;
  closeClusterAfterReview: (clusterId: string, reason?: string) => void;
  resetDemoData: () => Promise<void>;
}

const FloodContext = createContext<FloodContextValue | null>(null);

function getAuthHeaders(): Record<string, string> {
  try {
    const token = sessionStorage.getItem('flood_night_officer_token');
    if (token) {
      return { Authorization: `Bearer ${token}` };
    }
  } catch {
    // Ignore storage error
  }
  return {};
}

export const FloodProvider: React.FC<{
  children: React.ReactNode;
  actorName?: string;
  onUnauthorized?: () => void;
}> = ({ children, actorName = 'Duty Officer', onUnauthorized }) => {
  const [state, setState] = useState<PersistedFloodState>(() => loadStoredFloodState());
  const [persistenceInfo, setPersistenceInfo] = useState<PersistenceInfo>({
    mode: 'local-only',
    sharedAcrossDevices: false,
    label: 'Connecting to shared command store…',
  });
  const [apiEngineState, setApiEngineState] = useState<ApiEngineStatus>('checking');
  const [activeGeminiModel, setActiveGeminiModel] = useState<string>('gemini-3.5-flash-lite');
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
  const [selectedClusterId, setSelectedClusterId] = useState<string | null>(
    () => state.clusters[0]?.id ?? null
  );

  const stateRef = useRef<PersistedFloodState>(state);
  const mutationEpochRef = useRef(0);
  const initialHydratedRef = useRef(false);

  useEffect(() => {
    stateRef.current = state;
    saveStoredFloodState(state);
  }, [state]);

  const refreshApiHealth = useCallback(async () => {
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        ok?: boolean;
        geminiConfigured?: boolean;
        model?: string;
      };
      if (data.model) {
        setActiveGeminiModel(data.model);
      }
      setApiEngineState(data.geminiConfigured ? 'gemini' : 'fallback');
    } catch {
      setApiEngineState('offline');
    }
  }, []);

  const reportEngineState = useCallback((status: ApiEngineStatus, modelName?: string) => {
    setApiEngineState(status);
    if (modelName) {
      setActiveGeminiModel(modelName);
    }
  }, []);

  useEffect(() => {
    void refreshApiHealth();
  }, [refreshApiHealth]);

  const pushStateToServer = useCallback(
    async (nextState: PersistedFloodState) => {
      try {
        const res = await fetch('/api/state', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            ...getAuthHeaders(),
          },
          body: JSON.stringify({ state: nextState }),
        });
        if (res.status === 401) {
          onUnauthorized?.();
          throw new Error('Officer session expired. Please sign in again.');
        }
        if (!res.ok) {
          const errBody = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errBody.error || `State save failed (${res.status})`);
        }
        const data = (await res.json()) as {
          state?: PersistedFloodState;
          persistence?: PersistenceInfo;
        };
        if (data.persistence) {
          setPersistenceInfo(data.persistence);
        }
        setLastSyncError(null);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to sync with shared store';
        setLastSyncError(msg);
      }
    },
    [onUnauthorized]
  );

  const refreshSharedState = useCallback(async () => {
    const epochAtStart = mutationEpochRef.current;
    setIsSyncing(true);
    try {
      const res = await fetch('/api/state', {
        cache: 'no-store',
        credentials: 'same-origin',
        headers: {
          ...getAuthHeaders(),
        },
      });
      if (res.status === 401) {
        onUnauthorized?.();
        return;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        state?: PersistedFloodState;
        persistence?: PersistenceInfo;
      };
      if (epochAtStart !== mutationEpochRef.current) {
        return;
      }
      if (data.persistence) {
        setPersistenceInfo(data.persistence);
      }
      setLastSyncError(null);

      if (!data.state) return;
      let serverState = normalizePersistedFloodState(data.state);
      const localState = stateRef.current;

      // Merge any pending client-fallback citizen reports so offline/failed submissions reach the live Intake & Map dashboard
      const pendingLocal = [...readPendingLocalSubmissions()].sort((a, b) => {
        const ta = Date.parse(a.submittedAtISO || '');
        const tb = Date.parse(b.submittedAtISO || '');
        return (Number.isFinite(ta) ? ta : 0) - (Number.isFinite(tb) ? tb : 0);
      });
      let mergedPending = false;
      if (pendingLocal.length > 0) {
        for (const item of pendingLocal) {
          const alreadySynced = (serverState.intakeSubmissions ?? []).some(
            (s) =>
              s.reportId === item.reportId ||
              (s.originalText === item.input.text.trim() &&
                Math.abs(Date.parse(s.submittedAtISO) - Date.parse(item.submittedAtISO)) < 120_000)
          );
          if (!alreadySynced) {
            const outcome = applyTriageToState(
              serverState,
              {
                channel: 'Citizen Web Portal',
                text: item.input.text.trim(),
                reporterLabel: item.input.contactInfo?.trim() || undefined,
                locationHint: item.input.locationHint?.trim() || undefined,
                peopleAffected: item.input.peopleAffected,
                specialAssistanceCount: item.input.specialAssistanceCount,
                evidenceImage: item.input.evidenceImage,
                evidenceCaption: item.input.evidenceCaption,
                submittedCoords: item.input.submittedCoords,
                aiStatus: 'fallback',
              },
              item.triage
            );
            serverState = outcome.nextState;
            mergedPending = true;
          }
        }
        serverState = {
          ...serverState,
          intakeSubmissions: sortIntakeSubmissionsNewestFirst(serverState.intakeSubmissions),
        };
        clearPendingLocalSubmissions();
        if (mergedPending) {
          void pushStateToServer(serverState);
        }
      }

      const latestLiveSub = serverState.intakeSubmissions?.find(
        (s) => s.aiStatus === 'completed' && s.triage?.source && s.triage.source !== 'deterministic-fallback'
      );
      if (latestLiveSub) {
        setApiEngineState('gemini');
        setActiveGeminiModel(latestLiveSub.triage.source);
      } else {
        setApiEngineState((prev) => {
          if (prev === 'offline') {
            void refreshApiHealth();
          }
          return prev;
        });
      }

      if (data.persistence?.sharedAcrossDevices) {
        const shouldAdopt =
          mergedPending ||
          !initialHydratedRef.current ||
          serverState.revision !== localState.revision ||
          serverState.updatedAtISO !== localState.updatedAtISO;

        initialHydratedRef.current = true;
        if (shouldAdopt) {
          stateRef.current = serverState;
          setState(serverState);
          setSelectedClusterId((prev) =>
            prev && serverState.clusters.some((c) => c.id === prev)
              ? prev
              : serverState.clusters[0]?.id ?? null
          );
        }
      } else {
        initialHydratedRef.current = true;
        // Preserve previously persisted localStorage reports even across volatile serverless restarts
        const storedLocal = loadStoredFloodState();
        let bestLocal =
          (storedLocal.intakeSubmissions?.length ?? 0) > (localState.intakeSubmissions?.length ?? 0) ||
          storedLocal.revision > localState.revision
            ? storedLocal
            : localState;

        if (pendingLocal.length > 0) {
          for (const item of pendingLocal) {
            const alreadyInLocal = (bestLocal.intakeSubmissions ?? []).some(
              (s) =>
                s.reportId === item.reportId ||
                (s.originalText === item.input.text.trim() &&
                  Math.abs(Date.parse(s.submittedAtISO) - Date.parse(item.submittedAtISO)) < 120_000)
            );
            if (!alreadyInLocal) {
              const outcome = applyTriageToState(
                bestLocal,
                {
                  channel: 'Citizen Web Portal',
                  text: item.input.text.trim(),
                  reporterLabel: item.input.contactInfo?.trim() || undefined,
                  locationHint: item.input.locationHint?.trim() || undefined,
                  peopleAffected: item.input.peopleAffected,
                  specialAssistanceCount: item.input.specialAssistanceCount,
                  evidenceImage: item.input.evidenceImage,
                  evidenceCaption: item.input.evidenceCaption,
                  submittedCoords: item.input.submittedCoords,
                  aiStatus: 'fallback',
                },
                item.triage
              );
              bestLocal = outcome.nextState;
            }
          }
        }

        bestLocal = {
          ...bestLocal,
          intakeSubmissions: sortIntakeSubmissionsNewestFirst(bestLocal.intakeSubmissions),
        };

        const localSubCount = bestLocal.intakeSubmissions.length;
        const serverSubCount = serverState.intakeSubmissions.length;
        const localHasNewer =
          bestLocal.revision > serverState.revision || localSubCount > serverSubCount;

        if (!localHasNewer && serverSubCount > localSubCount && serverState.revision > bestLocal.revision) {
          stateRef.current = serverState;
          setState(serverState);
        } else {
          if (bestLocal !== localState) {
            stateRef.current = bestLocal;
            setState(bestLocal);
          }
          if (localHasNewer) {
            void pushStateToServer(bestLocal);
          }
        }
      }
    } catch {
      setPersistenceInfo({
        mode: 'local-only',
        sharedAcrossDevices: false,
        label: 'Browser Storage (Command API offline)',
      });
    } finally {
      setIsSyncing(false);
    }
  }, [onUnauthorized, pushStateToServer, refreshApiHealth]);

  useEffect(() => {
    void refreshSharedState();
  }, [refreshSharedState]);

  useEffect(() => {
    if (!persistenceInfo.sharedAcrossDevices) return;

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshSharedState();
      }
    }, 2500);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void refreshSharedState();
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [persistenceInfo.sharedAcrossDevices, refreshSharedState]);

  const commitState = useCallback(
    (nextState: PersistedFloodState) => {
      const normalizedState: PersistedFloodState = {
        ...nextState,
        intakeSubmissions: sortIntakeSubmissionsNewestFirst(nextState.intakeSubmissions),
      };
      mutationEpochRef.current += 1;
      stateRef.current = normalizedState;
      setState(normalizedState);
      void pushStateToServer(normalizedState);
    },
    [pushStateToServer]
  );

  const sortedClusters = useMemo(() => {
    return [...state.clusters].sort((a, b) => {
      const aDone =
        a.status === 'Approved / Dispatched' ||
        a.isClosed ||
        a.isFalseReport ||
        deriveClusterVerificationStatus(a) === 'Closed after officer review' ||
        deriveClusterVerificationStatus(a) === 'Marked false after review';
      const bDone =
        b.status === 'Approved / Dispatched' ||
        b.isClosed ||
        b.isFalseReport ||
        deriveClusterVerificationStatus(b) === 'Closed after officer review' ||
        deriveClusterVerificationStatus(b) === 'Marked false after review';
      if (aDone && !bDone) return 1;
      if (bDone && !aDone) return -1;
      return b.priorityScore - a.priorityScore;
    });
  }, [state.clusters]);

  const applyTriageResult = useCallback(
    (
      channel: ReportChannel,
      text: string,
      reporterLabel: string,
      result: GeminiTriageResponse,
      extras?: ApplyTriageExtras
    ) => {
      const outcome = applyTriageToState(
        stateRef.current,
        {
          channel,
          text,
          reporterLabel,
          locationHint: extras?.locationHint,
          peopleAffected: extras?.peopleAffected,
          specialAssistanceCount: extras?.specialAssistanceCount,
          evidenceImage: extras?.evidenceImage,
          evidenceCaption: extras?.evidenceCaption,
          resolvedUnverifiedId: extras?.resolvedUnverifiedId,
          submittedCoords: extras?.submittedCoords,
        },
        result
      );

      commitState(outcome.nextState);
      if (result.source !== 'deterministic-fallback') {
        setApiEngineState('gemini');
        setActiveGeminiModel(result.source);
      } else {
        setApiEngineState('fallback');
      }

      if (outcome.createdOrUpdatedClusterId) {
        setSelectedClusterId(outcome.createdOrUpdatedClusterId);
      }

      return {
        createdOrUpdatedClusterId: outcome.createdOrUpdatedClusterId,
        unverifiedId: outcome.unverifiedId,
        submission: outcome.submission,
      };
    },
    [commitState]
  );

  const approveDispatch = useCallback(
    (clusterId: string, unitId: string, note?: string) => {
      const prev = stateRef.current;
      const timestamp = formatNowIST();
      const unit = prev.units.find((u) => u.id === unitId);
      const cluster = prev.clusters.find((c) => c.id === clusterId);
      if (!unit || !cluster) return;

      const reason =
        note?.trim() || `Officer approved ${unit.name} deployment to ${cluster.neighborhood}.`;

      const updatedUnits = prev.units.map((u) =>
        u.id === unitId ? { ...u, status: 'Dispatched' as const, assignedClusterId: clusterId } : u
      );

      const updatedClusters = prev.clusters.map((c) =>
        c.id === clusterId
          ? {
              ...c,
              status: 'Approved / Dispatched' as const,
              verificationStatus: 'Field verified' as const,
              verifiedBy: actorName,
              verifiedAt: timestamp,
              verificationNote: reason,
              assignedUnitId: unit.id,
              assignedUnitLabel: unit.name,
              updatedAt: timestamp,
            }
          : c
      );

      const logEntry: DecisionLogEntry = {
        id: `LOG-${String(prev.decisionLog.length + 1).padStart(3, '0')}`,
        timestamp,
        actor: actorName,
        officerAction: 'Approved Dispatch',
        clusterId: cluster.id,
        clusterTitle: cluster.title,
        unitId: unit.id,
        unitName: unit.name,
        note: reason,
        reason,
      };

      commitState({
        ...prev,
        units: updatedUnits,
        clusters: updatedClusters,
        decisionLog: [logEntry, ...prev.decisionLog],
        rejectedRecommendationClusterIds: prev.rejectedRecommendationClusterIds.filter(
          (id) => id !== clusterId
        ),
        revision: (prev.revision ?? 1) + 1,
        updatedAtISO: new Date().toISOString(),
      });
    },
    [actorName, commitState]
  );

  const rejectRecommendation = useCallback(
    (clusterId: string, note?: string) => {
      const prev = stateRef.current;
      const timestamp = formatNowIST();
      const cluster = prev.clusters.find((c) => c.id === clusterId);
      if (!cluster) return;

      const reason =
        note?.trim() ||
        `Officer declined AI recommendation for ${cluster.neighborhood}; resource kept available for alternative ward.`;

      const logEntry: DecisionLogEntry = {
        id: `LOG-${String(prev.decisionLog.length + 1).padStart(3, '0')}`,
        timestamp,
        actor: actorName,
        officerAction: 'Rejected Recommendation',
        clusterId: cluster.id,
        clusterTitle: cluster.title,
        note: reason,
        reason,
      };

      commitState({
        ...prev,
        rejectedRecommendationClusterIds: Array.from(
          new Set([...prev.rejectedRecommendationClusterIds, clusterId])
        ),
        decisionLog: [logEntry, ...prev.decisionLog],
        revision: (prev.revision ?? 1) + 1,
        updatedAtISO: new Date().toISOString(),
      });
    },
    [actorName, commitState]
  );

  const reassignUnit = useCallback(
    (unitId: string, toClusterId: string, note?: string) => {
      const prev = stateRef.current;
      const timestamp = formatNowIST();
      const unit = prev.units.find((u) => u.id === unitId);
      const toCluster = prev.clusters.find((c) => c.id === toClusterId);
      if (!unit || !toCluster) return;

      const reason =
        note?.trim() || `Reassigned ${unit.name} to ${toCluster.title} (${toCluster.neighborhood}).`;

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
            verificationStatus: 'Field verified' as const,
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
        actor: actorName,
        officerAction: 'Reassigned Resource',
        clusterId: toCluster.id,
        clusterTitle: toCluster.title,
        unitId: unit.id,
        unitName: unit.name,
        note: reason,
        reason,
      };

      commitState({
        ...prev,
        units: updatedUnits,
        clusters: updatedClusters,
        decisionLog: [logEntry, ...prev.decisionLog],
        rejectedRecommendationClusterIds: prev.rejectedRecommendationClusterIds.filter(
          (id) => id !== toClusterId
        ),
        revision: (prev.revision ?? 1) + 1,
        updatedAtISO: new Date().toISOString(),
      });
    },
    [actorName, commitState]
  );

  const requestVerification = useCallback(
    (clusterId: string, note?: string) => {
      const prev = stateRef.current;
      const timestamp = formatNowIST();
      const cluster = prev.clusters.find((c) => c.id === clusterId);
      if (!cluster) return;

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
          verificationStatus: 'Needs verification' as ReportVerificationStatus,
          missingInfo: Array.from(new Set([...c.missingInfo, verificationNote])),
          updatedAt: timestamp,
        };
      });

      const logEntry: DecisionLogEntry = {
        id: `LOG-${String(prev.decisionLog.length + 1).padStart(3, '0')}`,
        timestamp,
        actor: actorName,
        officerAction: 'Requested Verification',
        clusterId: cluster.id,
        clusterTitle: cluster.title,
        note: verificationNote,
        reason: verificationNote,
      };

      commitState({
        ...prev,
        clusters: updatedClusters,
        decisionLog: [logEntry, ...prev.decisionLog],
        revision: (prev.revision ?? 1) + 1,
        updatedAtISO: new Date().toISOString(),
      });
    },
    [actorName, commitState]
  );

  const resolveContradiction = useCallback(
    (clusterId: string, resolution: 'confirm-flooded' | 'confirm-clear', note?: string) => {
      const prev = stateRef.current;
      const timestamp = formatNowIST();
      const cluster = prev.clusters.find((c) => c.id === clusterId);
      if (!cluster) return;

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

      const nextVerificationStatus: ReportVerificationStatus =
        resolution === 'confirm-flooded' ? 'Field verified' : 'Closed after officer review';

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
              verificationStatus: nextVerificationStatus,
              verifiedBy: actorName,
              verifiedAt: timestamp,
              verificationNote: resolvedNote,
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
        actor: actorName,
        officerAction: 'Resolved Contradiction',
        clusterId: cluster.id,
        clusterTitle: cluster.title,
        note: resolvedNote,
        reason: resolvedNote,
      };

      commitState({
        ...prev,
        clusters: updatedClusters,
        decisionLog: [logEntry, ...prev.decisionLog],
        revision: (prev.revision ?? 1) + 1,
        updatedAtISO: new Date().toISOString(),
      });
    },
    [actorName, commitState]
  );

  const markClusterCorroborated = useCallback(
    (clusterId: string, reason?: string) => {
      const prev = stateRef.current;
      const timestamp = formatNowIST();
      const cluster = prev.clusters.find((c) => c.id === clusterId);
      if (!cluster) return;

      const auditReason =
        reason?.trim() || `Officer confirmed independent corroboration for ${cluster.landmark}.`;

      const updatedClusters = prev.clusters.map((c) => {
        if (c.id !== clusterId) return c;
        const boostedCorrob = Math.max(c.reliabilityBreakdown.corroboration, 26);
        const nextBreakdown = { ...c.reliabilityBreakdown, corroboration: boostedCorrob };
        const nextScore = Math.min(
          100,
          nextBreakdown.corroboration +
            nextBreakdown.specificity +
            nextBreakdown.consistency +
            nextBreakdown.recency
        );
        return {
          ...c,
          status:
            c.status === 'Approved / Dispatched'
              ? ('Approved / Dispatched' as const)
              : ('High Reliability' as const),
          verificationStatus: 'Corroborated' as const,
          verifiedBy: actorName,
          verifiedAt: timestamp,
          verificationNote: auditReason,
          isClosed: false,
          isFalseReport: false,
          reliabilityBreakdown: nextBreakdown,
          reliabilityScore: nextScore,
          priorityScore: computePriorityScore({
            urgency: c.urgency,
            reliabilityScore: nextScore,
            peopleAtRisk: c.peopleAtRisk,
            vulnerableCount: c.vulnerableCount,
            contradictions: c.contradictions,
          }),
          updatedAt: timestamp,
        };
      });

      const updatedSubmissions = (prev.intakeSubmissions ?? []).map((s) =>
        s.targetClusterId === clusterId ? { ...s, verificationStatus: 'Corroborated' as const } : s
      );

      const logEntry: DecisionLogEntry = {
        id: `LOG-${String(prev.decisionLog.length + 1).padStart(3, '0')}`,
        timestamp,
        actor: actorName,
        officerAction: 'Marked Corroborated',
        clusterId: cluster.id,
        clusterTitle: cluster.title,
        note: auditReason,
        reason: auditReason,
      };

      commitState({
        ...prev,
        clusters: updatedClusters,
        intakeSubmissions: updatedSubmissions,
        decisionLog: [logEntry, ...prev.decisionLog],
        revision: (prev.revision ?? 1) + 1,
        updatedAtISO: new Date().toISOString(),
      });
    },
    [actorName, commitState]
  );

  const requestMoreInfoForCluster = useCallback(
    (clusterId: string, reason: string) => {
      const prev = stateRef.current;
      const timestamp = formatNowIST();
      const cluster = prev.clusters.find((c) => c.id === clusterId);
      if (!cluster) return;

      const auditReason =
        reason.trim() || `Officer requested callback / street details for ${cluster.id}.`;

      const updatedClusters = prev.clusters.map((c) =>
        c.id === clusterId
          ? {
              ...c,
              status:
                c.contradictions.length > 0
                  ? ('Contradiction Flagged' as const)
                  : ('Needs Verification' as const),
              verificationStatus: 'Needs verification' as const,
              missingInfo: Array.from(new Set([...c.missingInfo, auditReason])),
              updatedAt: timestamp,
            }
          : c
      );

      const logEntry: DecisionLogEntry = {
        id: `LOG-${String(prev.decisionLog.length + 1).padStart(3, '0')}`,
        timestamp,
        actor: actorName,
        officerAction: 'Requested More Information',
        clusterId: cluster.id,
        clusterTitle: cluster.title,
        note: auditReason,
        reason: auditReason,
      };

      commitState({
        ...prev,
        clusters: updatedClusters,
        decisionLog: [logEntry, ...prev.decisionLog],
        revision: (prev.revision ?? 1) + 1,
        updatedAtISO: new Date().toISOString(),
      });
    },
    [actorName, commitState]
  );

  const sendClusterForFieldVerification = useCallback(
    (clusterId: string, reason?: string) => {
      const prev = stateRef.current;
      const timestamp = formatNowIST();
      const cluster = prev.clusters.find((c) => c.id === clusterId);
      if (!cluster) return;

      const auditReason =
        reason?.trim() ||
        `GHMC ward scout dispatched for physical verification at ${cluster.landmark}.`;

      const updatedClusters = prev.clusters.map((c) =>
        c.id === clusterId
          ? {
              ...c,
              status:
                c.status === 'Approved / Dispatched'
                  ? ('Approved / Dispatched' as const)
                  : c.contradictions.length > 0
                    ? ('Contradiction Flagged' as const)
                    : ('Needs Verification' as const),
              verificationStatus: 'Needs verification' as const,
              missingInfo: Array.from(new Set([...c.missingInfo, auditReason])),
              updatedAt: timestamp,
            }
          : c
      );

      const logEntry: DecisionLogEntry = {
        id: `LOG-${String(prev.decisionLog.length + 1).padStart(3, '0')}`,
        timestamp,
        actor: actorName,
        officerAction: 'Sent for Field Verification',
        clusterId: cluster.id,
        clusterTitle: cluster.title,
        note: auditReason,
        reason: auditReason,
      };

      commitState({
        ...prev,
        clusters: updatedClusters,
        decisionLog: [logEntry, ...prev.decisionLog],
        revision: (prev.revision ?? 1) + 1,
        updatedAtISO: new Date().toISOString(),
      });
    },
    [actorName, commitState]
  );

  const mergeRelatedClusters = useCallback(
    (sourceClusterId: string, targetClusterId: string, reason?: string) => {
      if (sourceClusterId === targetClusterId) return;
      const prev = stateRef.current;
      const timestamp = formatNowIST();
      const source = prev.clusters.find((c) => c.id === sourceClusterId);
      const target = prev.clusters.find((c) => c.id === targetClusterId);
      if (!source || !target) return;

      const auditReason =
        reason?.trim() ||
        `Officer merged related reports from ${source.id} (${source.title}) into ${target.id} (${target.title}).`;

      const mergedReportIds = new Set(target.reports.map((r) => r.id));
      const newReports = source.reports.filter((r) => !mergedReportIds.has(r.id));

      const updatedClusters = prev.clusters
        .filter((c) => c.id !== sourceClusterId)
        .map((c) => {
          if (c.id !== targetClusterId) return c;
          return {
            ...c,
            reports: [...newReports, ...c.reports],
            verificationStatus:
              c.status === 'Approved / Dispatched'
                ? ('Field verified' as const)
                : ('Corroborated' as const),
            updatedAt: timestamp,
            whyFirst: `${c.whyFirst} (${auditReason})`,
          };
        });

      const updatedSubmissions = (prev.intakeSubmissions ?? []).map((s) =>
        s.targetClusterId === sourceClusterId
          ? { ...s, targetClusterId, matchedClusterTitle: target.title }
          : s
      );

      const logEntry: DecisionLogEntry = {
        id: `LOG-${String(prev.decisionLog.length + 1).padStart(3, '0')}`,
        timestamp,
        actor: actorName,
        officerAction: 'Merged Reports',
        clusterId: target.id,
        clusterTitle: target.title,
        note: auditReason,
        reason: auditReason,
      };

      setSelectedClusterId(target.id);
      commitState({
        ...prev,
        clusters: updatedClusters,
        intakeSubmissions: updatedSubmissions,
        decisionLog: [logEntry, ...prev.decisionLog],
        revision: (prev.revision ?? 1) + 1,
        updatedAtISO: new Date().toISOString(),
      });
    },
    [actorName, commitState]
  );

  const markClusterFalse = useCallback(
    (clusterId: string, mandatoryReason: string): boolean => {
      const cleanedReason = mandatoryReason.trim();
      if (cleanedReason.length < 5) {
        return false;
      }

      const prev = stateRef.current;
      const timestamp = formatNowIST();
      const cluster = prev.clusters.find((c) => c.id === clusterId);
      if (!cluster) return false;

      // Release assigned unit if one was allocated
      const updatedUnits = cluster.assignedUnitId
        ? prev.units.map((u) =>
            u.id === cluster.assignedUnitId
              ? { ...u, status: 'Available' as const, assignedClusterId: null }
              : u
          )
        : prev.units;

      const updatedClusters = prev.clusters.map((c) =>
        c.id === clusterId
          ? {
              ...c,
              verificationStatus: 'Marked false after review' as const,
              isFalseReport: true,
              isClosed: true,
              verifiedBy: actorName,
              verifiedAt: timestamp,
              verificationNote: cleanedReason,
              assignedUnitId: null,
              assignedUnitLabel: null,
              priorityScore: 10,
              updatedAt: timestamp,
            }
          : c
      );

      const updatedSubmissions = (prev.intakeSubmissions ?? []).map((s) =>
        s.targetClusterId === clusterId
          ? { ...s, verificationStatus: 'Marked false after review' as const }
          : s
      );

      const logEntry: DecisionLogEntry = {
        id: `LOG-${String(prev.decisionLog.length + 1).padStart(3, '0')}`,
        timestamp,
        actor: actorName,
        officerAction: 'Marked False',
        clusterId: cluster.id,
        clusterTitle: cluster.title,
        note: cleanedReason,
        reason: cleanedReason,
      };

      commitState({
        ...prev,
        units: updatedUnits,
        clusters: updatedClusters,
        intakeSubmissions: updatedSubmissions,
        decisionLog: [logEntry, ...prev.decisionLog],
        revision: (prev.revision ?? 1) + 1,
        updatedAtISO: new Date().toISOString(),
      });
      return true;
    },
    [actorName, commitState]
  );

  const closeClusterAfterReview = useCallback(
    (clusterId: string, reason?: string) => {
      const prev = stateRef.current;
      const timestamp = formatNowIST();
      const cluster = prev.clusters.find((c) => c.id === clusterId);
      if (!cluster) return;

      const auditReason =
        reason?.trim() || `Officer closed incident ${cluster.id} after verification review.`;

      const updatedClusters = prev.clusters.map((c) =>
        c.id === clusterId
          ? {
              ...c,
              verificationStatus: 'Closed after officer review' as const,
              isClosed: true,
              verifiedBy: actorName,
              verifiedAt: timestamp,
              verificationNote: auditReason,
              priorityScore: Math.min(c.priorityScore, 20),
              updatedAt: timestamp,
            }
          : c
      );

      const updatedSubmissions = (prev.intakeSubmissions ?? []).map((s) =>
        s.targetClusterId === clusterId
          ? { ...s, verificationStatus: 'Closed after officer review' as const }
          : s
      );

      const logEntry: DecisionLogEntry = {
        id: `LOG-${String(prev.decisionLog.length + 1).padStart(3, '0')}`,
        timestamp,
        actor: actorName,
        officerAction: 'Closed After Review',
        clusterId: cluster.id,
        clusterTitle: cluster.title,
        note: auditReason,
        reason: auditReason,
      };

      commitState({
        ...prev,
        clusters: updatedClusters,
        intakeSubmissions: updatedSubmissions,
        decisionLog: [logEntry, ...prev.decisionLog],
        revision: (prev.revision ?? 1) + 1,
        updatedAtISO: new Date().toISOString(),
      });
    },
    [actorName, commitState]
  );

  const resetDemoData = useCallback(async () => {
    mutationEpochRef.current += 1;
    try {
      localStorage.removeItem(FLOOD_STATE_STORAGE_KEY);
      localStorage.removeItem('flood_night_state_v1');
      clearPendingLocalSubmissions();
    } catch {
      // Ignore
    }

    try {
      const res = await fetch('/api/reset', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          ...getAuthHeaders(),
        },
      });
      if (res.ok) {
        const data = (await res.json()) as {
          state?: PersistedFloodState;
          persistence?: PersistenceInfo;
        };
        if (data.persistence) {
          setPersistenceInfo(data.persistence);
        }
        if (data.state) {
          const fresh = normalizePersistedFloodState(data.state);
          stateRef.current = fresh;
          setState(fresh);
          setSelectedClusterId(fresh.clusters[0]?.id ?? null);
          setLastSyncError(null);
          return;
        }
      }
    } catch {
      // Fall through to local reset
    }

    const fresh = createSeedState();
    stateRef.current = fresh;
    setState(fresh);
    setSelectedClusterId(fresh.clusters[0]?.id ?? null);
  }, []);

  return (
    <FloodContext.Provider
      value={{
        actorName,
        clusters: state.clusters,
        sortedClusters,
        unverifiedReports: state.unverifiedReports,
        units: state.units,
        decisionLog: state.decisionLog,
        rejectedRecommendationClusterIds: state.rejectedRecommendationClusterIds,
        intakeSubmissions: state.intakeSubmissions,
        persistenceInfo,
        apiEngineState,
        activeGeminiModel,
        refreshApiHealth,
        reportEngineState,
        isSyncing,
        lastSyncError,
        selectedClusterId,
        setSelectedClusterId,
        refreshSharedState,
        applyTriageResult,
        approveDispatch,
        rejectRecommendation,
        reassignUnit,
        requestVerification,
        resolveContradiction,
        markClusterCorroborated,
        requestMoreInfoForCluster,
        sendClusterForFieldVerification,
        mergeRelatedClusters,
        markClusterFalse,
        closeClusterAfterReview,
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
