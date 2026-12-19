export type ReportChannel =
  | 'Citizen Web Portal'
  | 'WhatsApp'
  | 'Telegram'
  | 'Phone Call'
  | 'Social Media'
  | 'Helpline';

export type ClusterStatus =
  | 'High Reliability'
  | 'Needs Verification'
  | 'Contradiction Flagged'
  | 'Approved / Dispatched';

export type IncidentType =
  | 'Waterlogging'
  | 'Trapped Residents'
  | 'Drain Overflow'
  | 'Electrical Hazard'
  | 'Road Submersion'
  | 'Medical Evacuation'
  | 'Unverified Distress';

export type UrgencyLevel = 'Critical' | 'High' | 'Moderate' | 'Low';

export type ReportVerificationStatus =
  | 'New report'
  | 'Needs verification'
  | 'Corroborated'
  | 'Contradictory information'
  | 'Field verified'
  | 'Closed after officer review'
  | 'Marked false after review';

export type LocationConsistencyStatus =
  | 'Matched'
  | 'Mismatch Flagged'
  | 'Coords Only'
  | 'Landmark Only'
  | 'Missing Location';

export type AIAnalysisStatus = 'completed' | 'fallback' | 'failed';

export interface TrustSignals {
  similarityScore: number; // 0-100
  similarReportIds: string[];
  coordinatedWarning: string | null;
  independentObservationCount: number;
  locationConsistency: LocationConsistencyStatus;
  locationConsistencyNote: string;
  repeatedImageMatchIds: string[];
  evidenceCheckNote: string;
}

export interface RawReport {
  id: string;
  channel: ReportChannel;
  text: string;
  timestamp: string;
  reporterLabel: string;
  isSeeded: boolean;
  evidenceImage?: string;
  evidenceCaption?: string;
  evidenceHash?: string;
  submittedCoords?: Coordinates;
  locationHint?: string;
  locationConsistency?: LocationConsistencyStatus;
  similarityScore?: number;
  similarReportIds?: string[];
  coordinatedWarning?: string | null;
}

export interface ContradictionAlert {
  id: string;
  summary: string;
  reportAId: string;
  reportBId: string;
  severity: 'high' | 'moderate';
}

export interface ReliabilityBreakdown {
  corroboration: number; // 0-35
  specificity: number;   // 0-30
  consistency: number;   // 0-20
  recency: number;       // 0-15
}

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface IncidentCluster {
  id: string;
  title: string;
  neighborhood: string;
  incidentType: IncidentType;
  status: ClusterStatus;
  reliabilityScore: number;
  reliabilityBreakdown: ReliabilityBreakdown;
  urgency: UrgencyLevel;
  priorityScore: number;
  peopleAtRisk: number;
  vulnerableCount: number;
  coords: Coordinates;
  landmark: string;
  missingInfo: string[];
  contradictions: ContradictionAlert[];
  reports: RawReport[];
  whyFirst: string;
  assignedUnitId: string | null;
  assignedUnitLabel: string | null;
  isSeeded: boolean;
  updatedAt: string;
  verificationStatus?: ReportVerificationStatus;
  trustSignals?: TrustSignals;
  verifiedBy?: string;
  verifiedAt?: string;
  verificationNote?: string;
  isClosed?: boolean;
  isFalseReport?: boolean;
}

export interface UnverifiedReport {
  id: string;
  channel: ReportChannel;
  text: string;
  timestamp: string;
  reporterLabel: string;
  incidentType: IncidentType;
  peopleAtRisk: number;
  urgency: UrgencyLevel;
  missingInfo: string[];
  reasoning: string;
  isSeeded: boolean;
  linkedClusterId?: string | null;
  evidenceImage?: string;
  evidenceCaption?: string;
  evidenceHash?: string;
  contactInfo?: string;
  landmarkInput?: string;
  submittedCoords?: Coordinates;
  aiStatus?: AIAnalysisStatus;
  verificationStatus?: ReportVerificationStatus;
  trustSignals?: TrustSignals;
}

export interface RescueUnit {
  id: string;
  name: string;
  type: 'Inflatable Boat' | 'Medical / Evac Team';
  status: 'Available' | 'Dispatched';
  assignedClusterId: string | null;
  baseZone: string;
}

export interface DecisionLogEntry {
  id: string;
  timestamp: string;
  actor?: string;
  officerAction:
    | 'Approved Dispatch'
    | 'Rejected Recommendation'
    | 'Reassigned Resource'
    | 'Requested Verification'
    | 'Resolved Contradiction'
    | 'Marked Corroborated'
    | 'Requested More Information'
    | 'Sent for Field Verification'
    | 'Merged Reports'
    | 'Marked False'
    | 'Closed After Review';
  clusterId: string;
  clusterTitle: string;
  unitId?: string;
  unitName?: string;
  note: string;
  reason?: string;
}

export interface ClusterSummaryForAI {
  id: string;
  title: string;
  neighborhood: string;
  landmark: string;
  incidentType: IncidentType;
  coords: Coordinates;
  reliabilityScore: number;
  peopleAtRisk: number;
  recentTexts: string[];
}

export interface TriageRequestPayload {
  channel: ReportChannel;
  text: string;
  reporterLabel?: string;
  locationHint?: string;
  submittedCoords?: Coordinates;
  peopleAffected?: number;
  specialAssistanceCount?: number;
  hasEvidenceImage?: boolean;
  existingClusters: ClusterSummaryForAI[];
}

export interface GeminiExtractedFields {
  incidentType: IncidentType;
  peopleAtRisk: number;
  vulnerableCount: number;
  landmark: string | null;
  neighborhood: string | null;
  approxCoords: Coordinates | null;
  urgency: UrgencyLevel;
  missingInfo: string[];
}

export type TriageSourceModel =
  | 'gemini-3.5-flash-lite'
  | 'gemini-flash-latest'
  | 'gemini-3-flash-preview'
  | 'deterministic-fallback';

export interface GeminiTriageResponse {
  source: TriageSourceModel;
  fallbackReason?: string;
  action: 'MERGED_INTO_CLUSTER' | 'CREATED_NEW_CLUSTER' | 'ROUTED_TO_NEEDS_VERIFICATION';
  targetClusterId: string | null;
  suggestedClusterTitle: string;
  extracted: GeminiExtractedFields;
  contradictionDetected: boolean;
  contradictionSummary: string | null;
  reliabilityScore: number;
  reliabilityDelta: number;
  reliabilityBreakdown: ReliabilityBreakdown;
  reasoning: string;
  whyFirst: string;
}

export interface IntakeSubmissionRecord {
  id: string;
  reportId: string;
  channel: ReportChannel;
  sourceLabel: string;
  submittedAt: string;
  submittedAtISO: string;
  originalText: string;
  landmarkInput?: string;
  peopleAffectedInput?: number;
  specialAssistanceInput?: number;
  contactInfo?: string;
  submittedCoords?: Coordinates;
  evidenceImage?: string;
  evidenceCaption?: string;
  evidenceHash?: string;
  aiStatus: AIAnalysisStatus;
  triage: GeminiTriageResponse;
  targetClusterId: string | null;
  unverifiedId: string | null;
  verificationStatus: ReportVerificationStatus;
  trustSignals?: TrustSignals;
  matchedClusterTitle?: string | null;
}

export interface PublicCitizenReceipt {
  reportId: string;
  submittedAt: string;
  channel: ReportChannel;
  verificationStatus: ReportVerificationStatus;
  incidentType: IncidentType;
  urgency: UrgencyLevel;
  locationLabel: string;
  aiStatus: AIAnalysisStatus;
  requiresVerification: boolean;
  routingAction?: GeminiTriageResponse['action'];
  targetClusterId?: string | null;
  unverifiedId?: string | null;
}

export interface OfficerSessionInfo {
  authenticated: boolean;
  actor: string | null;
  badgeId?: string | null;
  customPasscodeConfigured: boolean;
}

export interface PersistedFloodState {
  clusters: IncidentCluster[];
  unverifiedReports: UnverifiedReport[];
  units: RescueUnit[];
  decisionLog: DecisionLogEntry[];
  rejectedRecommendationClusterIds: string[];
  intakeSubmissions: IntakeSubmissionRecord[];
  revision: number;
  updatedAtISO: string;
}

export type PersistenceMode = 'supabase' | 'server-file' | 'memory-volatile' | 'local-only';

export interface PersistenceInfo {
  mode: PersistenceMode;
  sharedAcrossDevices: boolean;
  label: string;
}

export interface CompetingIncidentNote {
  clusterId: string;
  neighborhood: string;
  priorityScore: number;
  reliabilityScore: number;
  reasonDeferred: string;
}

export interface DispatchRecommendation {
  clusterId: string;
  unitId: string;
  unitName: string;
  unitType: 'Inflatable Boat' | 'Medical / Evac Team';
  rank: number;
  reason: string;
  neighborhoodSpreadNote: string;
  competingIncidents: CompetingIncidentNote[];
}

export interface IntakeDraft {
  unverifiedId?: string;
  channel: ReportChannel;
  reporterLabel: string;
  locationHint: string;
  text: string;
}
