export type ReportChannel =
  | 'WhatsApp'
  | 'Phone Call'
  | 'Social Media'
  | 'Helpline'
  | 'Citizen Web Portal';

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

export interface RawReport {
  id: string;
  channel: ReportChannel;
  text: string;
  timestamp: string;
  reporterLabel: string;
  isSeeded: boolean;
  evidenceImage?: string;
  evidenceCaption?: string;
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
  officerAction:
    | 'Approved Dispatch'
    | 'Rejected Recommendation'
    | 'Reassigned Resource'
    | 'Requested Verification'
    | 'Resolved Contradiction';
  clusterId: string;
  clusterTitle: string;
  unitId?: string;
  unitName?: string;
  note: string;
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

export interface GeminiTriageResponse {
  source: 'gemini-2.5-flash' | 'deterministic-fallback';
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
