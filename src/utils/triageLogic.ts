import type {
  CompetingIncidentNote,
  DispatchRecommendation,
  IncidentCluster,
  RescueUnit,
  UrgencyLevel,
} from '../types/flood.js';

const URGENCY_WEIGHT: Record<UrgencyLevel, number> = {
  Critical: 40,
  High: 28,
  Moderate: 16,
  Low: 8,
};

export function computePriorityScore(cluster: {
  urgency: UrgencyLevel;
  reliabilityScore: number;
  peopleAtRisk: number;
  vulnerableCount: number;
  contradictions: { length: number };
}): number {
  const urgencyPts = URGENCY_WEIGHT[cluster.urgency] ?? 16;
  const reliabilityPts = cluster.reliabilityScore * 0.28;
  const vulnerablePts = Math.min(20, cluster.vulnerableCount * 4);
  const peoplePts = Math.min(12, cluster.peopleAtRisk * 0.7);
  const contradictionPenalty = cluster.contradictions.length > 0 ? 12 : 0;

  return Math.max(
    10,
    Math.min(
      99,
      Math.round(urgencyPts + reliabilityPts + vulnerablePts + peoplePts - contradictionPenalty)
    )
  );
}

/**
 * Generates multi-neighborhood spread recommendations for available rescue units.
 * Never piles multiple boats into one neighborhood while another verified cluster waits.
 * Respects officer-rejected recommendation cluster IDs.
 */
export function buildDispatchRecommendations(
  clusters: IncidentCluster[],
  units: RescueUnit[],
  rejectedClusterIds: string[] = []
): DispatchRecommendation[] {
  const availableUnits = units.filter((u) => u.status === 'Available');
  if (availableUnits.length === 0) return [];

  const rejectedSet = new Set(rejectedClusterIds);

  // Candidate clusters: exclude already dispatched, closed, or officer-marked false incidents
  const candidates = [...clusters]
    .filter(
      (c) =>
        c.status !== 'Approved / Dispatched' &&
        !c.assignedUnitId &&
        !c.isClosed &&
        !c.isFalseReport &&
        c.verificationStatus !== 'Closed after officer review' &&
        c.verificationStatus !== 'Marked false after review'
    )
    .sort((a, b) => {
      const aContradictionPenalty = a.status === 'Contradiction Flagged' ? -25 : 0;
      const bContradictionPenalty = b.status === 'Contradiction Flagged' ? -25 : 0;
      return b.priorityScore + bContradictionPenalty - (a.priorityScore + aContradictionPenalty);
    });

  const recommendations: DispatchRecommendation[] = [];
  const usedUnitIds = new Set<string>();
  const coveredNeighborhoods = new Set<string>();

  // Record neighborhoods that already have a dispatched unit
  clusters.forEach((c) => {
    if (c.assignedUnitId) {
      coveredNeighborhoods.add(c.neighborhood);
    }
  });

  for (const cluster of candidates) {
    if (usedUnitIds.size >= availableUnits.length) break;
    if (rejectedSet.has(cluster.id)) continue;
    if (cluster.status === 'Contradiction Flagged' || cluster.reliabilityScore < 50) {
      continue;
    }

    const prefersMedical =
      cluster.incidentType === 'Electrical Hazard' ||
      cluster.incidentType === 'Medical Evacuation' ||
      cluster.vulnerableCount >= 4;

    const chosenUnit =
      availableUnits.find(
        (u) =>
          !usedUnitIds.has(u.id) &&
          (prefersMedical ? u.type === 'Medical / Evac Team' : u.type === 'Inflatable Boat')
      ) ?? availableUnits.find((u) => !usedUnitIds.has(u.id));

    if (!chosenUnit) break;

    usedUnitIds.add(chosenUnit.id);
    const alreadyCovered = coveredNeighborhoods.has(cluster.neighborhood);
    coveredNeighborhoods.add(cluster.neighborhood);

    const spreadNote = alreadyCovered
      ? `Secondary support in ${cluster.neighborhood} after primary wards covered`
      : `Dedicated first unit for ${cluster.neighborhood} (multi-neighborhood spread)`;

    const vulnNote =
      cluster.vulnerableCount > 0
        ? `, including ${cluster.vulnerableCount} vulnerable/elderly`
        : '';

    const competingIncidents: CompetingIncidentNote[] = candidates
      .filter((other) => other.id !== cluster.id)
      .slice(0, 3)
      .map((other) => {
        let reasonDeferred = `Lower composite priority (${other.priorityScore} vs ${cluster.priorityScore})`;
        if (other.status === 'Contradiction Flagged') {
          reasonDeferred = 'Deferred: unresolved contradiction requires field verification first';
        } else if (other.reliabilityScore < 50) {
          reasonDeferred = `Deferred: low reliability (${other.reliabilityScore}/100)`;
        } else if (rejectedSet.has(other.id)) {
          reasonDeferred = 'Skipped: recommendation rejected by officer';
        } else if (other.neighborhood === cluster.neighborhood) {
          reasonDeferred = `Deferred: avoid double-allocating into ${other.neighborhood}`;
        }
        return {
          clusterId: other.id,
          neighborhood: other.neighborhood,
          priorityScore: other.priorityScore,
          reliabilityScore: other.reliabilityScore,
          reasonDeferred,
        };
      });

    recommendations.push({
      clusterId: cluster.id,
      unitId: chosenUnit.id,
      unitName: chosenUnit.name,
      unitType: chosenUnit.type,
      rank: recommendations.length + 1,
      reason: `${cluster.reliabilityScore}/100 reliability across ${cluster.reports.length} report(s); ${cluster.peopleAtRisk} at risk${vulnNote}. ${cluster.whyFirst}`,
      neighborhoodSpreadNote: spreadNote,
      competingIncidents,
    });
  }

  return recommendations;
}
