import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Anchor,
  ArrowRight,
  ArrowUpDown,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  HelpCircle,
  MapPin,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Users,
  XCircle,
} from 'lucide-react';
import { useFlood } from '../context/FloodContext';
import { useTheme } from '../context/ThemeContext';
import type { DecisionLogEntry, IncidentCluster } from '../types/flood';
import { buildDispatchRecommendations } from '../utils/triageLogic';
import { SeverityBadge } from './SeverityBadge';
import { StatusBadge } from './StatusBadge';

interface DispatchApprovalViewProps {
  highlightedClusterId: string | null;
  onOpenClusterOnMap?: (clusterId: string) => void;
}

type SortField = 'priorityScore' | 'reliabilityScore' | 'peopleAtRisk';
type BoardFilter = 'ALL' | 'BOATS' | 'MEDICAL' | 'RECOMMENDED' | 'APPROVED' | 'UNASSIGNED';
type TimelineFilter = 'ALL' | DecisionLogEntry['officerAction'];

export const DispatchApprovalView: React.FC<DispatchApprovalViewProps> = ({
  highlightedClusterId,
  onOpenClusterOnMap,
}) => {
  const {
    clusters,
    units,
    decisionLog,
    rejectedRecommendationClusterIds,
    approveDispatch,
    rejectRecommendation,
    reassignUnit,
    requestVerification,
  } = useFlood();
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  const [boardFilter, setBoardFilter] = useState<BoardFilter>('ALL');
  const [sortBy, setSortBy] = useState<SortField>('priorityScore');
  const [sortAsc, setSortAsc] = useState<boolean>(false);
  const [selectedUnitsByCluster, setSelectedUnitsByCluster] = useState<Record<string, string>>(
    {}
  );
  const [manualAssignClusterByUnit, setManualAssignClusterByUnit] = useState<
    Record<string, string>
  >({});
  const [reassignTargetByCluster, setReassignTargetByCluster] = useState<Record<string, string>>(
    {}
  );
  const [officerNotesByCluster, setOfficerNotesByCluster] = useState<Record<string, string>>({});
  const [timelineFilter, setTimelineFilter] = useState<TimelineFilter>('ALL');
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const availableUnits = useMemo(
    () => units.filter((u) => u.status === 'Available'),
    [units]
  );

  const dispatchedUnits = useMemo(
    () => units.filter((u) => u.status === 'Dispatched' && u.assignedClusterId),
    [units]
  );

  const recommendations = useMemo(
    () => buildDispatchRecommendations(clusters, units, rejectedRecommendationClusterIds),
    [clusters, units, rejectedRecommendationClusterIds]
  );

  const pendingClusters = useMemo(
    () =>
      [...clusters]
        .filter((c) => c.status !== 'Approved / Dispatched' && !c.assignedUnitId)
        .sort((a, b) => b.priorityScore - a.priorityScore),
    [clusters]
  );

  const sortedTableClusters = useMemo(() => {
    return [...clusters].sort((a, b) => {
      const diff = a[sortBy] - b[sortBy];
      return sortAsc ? diff : -diff;
    });
  }, [clusters, sortBy, sortAsc]);

  const totalBoats = units.filter((u) => u.type === 'Inflatable Boat').length;
  const availableBoats = availableUnits.filter((u) => u.type === 'Inflatable Boat').length;
  const totalMed = units.filter((u) => u.type === 'Medical / Evac Team').length;
  const availableMed = availableUnits.filter((u) => u.type === 'Medical / Evac Team').length;
  const approvedDispatchesCount = units.filter(
    (u) => u.status === 'Dispatched' && u.assignedClusterId
  ).length;
  const stagingUnitsCount = units.filter(
    (u) => u.status === 'Dispatched' && !u.assignedClusterId
  ).length;
  const recommendedUnitIds = useMemo(
    () => new Set(recommendations.map((r) => r.unitId)),
    [recommendations]
  );
  const unassignedStandbyCount = availableUnits.filter(
    (u) => !recommendedUnitIds.has(u.id)
  ).length;
  const utilizationPct = Math.round(
    (units.filter((u) => u.status === 'Dispatched').length / Math.max(1, units.length)) * 100
  );

  const boardUnits = useMemo(() => {
    return units.filter((unit) => {
      const isApproved = unit.status === 'Dispatched';
      const isRec = unit.status === 'Available' && recommendedUnitIds.has(unit.id);
      const isUnassigned = unit.status === 'Available' && !recommendedUnitIds.has(unit.id);
      switch (boardFilter) {
        case 'BOATS':
          return unit.type === 'Inflatable Boat';
        case 'MEDICAL':
          return unit.type === 'Medical / Evac Team';
        case 'RECOMMENDED':
          return isRec;
        case 'APPROVED':
          return isApproved;
        case 'UNASSIGNED':
          return isUnassigned;
        default:
          return true;
      }
    });
  }, [units, boardFilter, recommendedUnitIds]);

  const comparisonChartData = useMemo(() => {
    const boatsStandby = units.filter(
      (u) => u.type === 'Inflatable Boat' && u.status === 'Available' && !recommendedUnitIds.has(u.id)
    ).length;
    const boatsProposed = recommendations.filter(
      (r) => r.unitType === 'Inflatable Boat'
    ).length;
    const boatsApproved = units.filter(
      (u) => u.type === 'Inflatable Boat' && u.status === 'Dispatched'
    ).length;

    const medStandby = units.filter(
      (u) =>
        u.type === 'Medical / Evac Team' &&
        u.status === 'Available' &&
        !recommendedUnitIds.has(u.id)
    ).length;
    const medProposed = recommendations.filter(
      (r) => r.unitType === 'Medical / Evac Team'
    ).length;
    const medApproved = units.filter(
      (u) => u.type === 'Medical / Evac Team' && u.status === 'Dispatched'
    ).length;

    return [
      {
        category: 'Inflatable Boats',
        Approved: boatsApproved,
        Recommended: boatsProposed,
        Unassigned: boatsStandby,
      },
      {
        category: 'Medical / Evac',
        Approved: medApproved,
        Recommended: medProposed,
        Unassigned: medStandby,
      },
    ];
  }, [units, recommendations, recommendedUnitIds]);

  const filteredTimeline = useMemo(() => {
    if (timelineFilter === 'ALL') return decisionLog;
    return decisionLog.filter((entry) => entry.officerAction === timelineFilter);
  }, [decisionLog, timelineFilter]);

  const toggleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortBy(field);
      setSortAsc(false);
    }
  };

  const getChosenUnitId = (cluster: IncidentCluster): string => {
    if (selectedUnitsByCluster[cluster.id]) {
      return selectedUnitsByCluster[cluster.id];
    }
    const rec = recommendations.find((r) => r.clusterId === cluster.id);
    if (rec) return rec.unitId;
    return availableUnits[0]?.id ?? '';
  };

  const handleApprove = (cluster: IncidentCluster, unitId: string, fallbackNote?: string) => {
    if (!unitId) return;
    const unit = units.find((u) => u.id === unitId);
    const customNote = officerNotesByCluster[cluster.id]?.trim();
    approveDispatch(cluster.id, unitId, customNote || fallbackNote);
    setOfficerNotesByCluster((prev) => {
      const next = { ...prev };
      delete next[cluster.id];
      return next;
    });
    setActionFeedback(
      `Officer approved dispatch of ${unit?.name ?? unitId} to ${cluster.id} (${cluster.neighborhood}).`
    );
  };

  const handleRejectRecommendation = (cluster: IncidentCluster) => {
    const customNote = officerNotesByCluster[cluster.id]?.trim();
    rejectRecommendation(
      cluster.id,
      customNote ||
        `Officer declined AI wave recommendation for ${cluster.id} (${cluster.neighborhood}).`
    );
    setActionFeedback(
      `Declined recommendation for ${cluster.id}. Recomputed optimal spread across remaining sectors.`
    );
  };

  const handleReassign = (toCluster: IncidentCluster) => {
    const unitId = reassignTargetByCluster[toCluster.id] ?? dispatchedUnits[0]?.id;
    if (!unitId) return;
    const unit = units.find((u) => u.id === unitId);
    reassignUnit(unitId, toCluster.id);
    setActionFeedback(
      `Reassigned ${unit?.name ?? unitId} to ${toCluster.id} (${toCluster.neighborhood}).`
    );
  };

  const handleRequestVerification = (cluster: IncidentCluster) => {
    requestVerification(
      cluster.id,
      `Officer requested field verification for ${cluster.neighborhood} prior to unit commitment.`
    );
    setActionFeedback(`Requested field verification for ${cluster.id} (${cluster.neighborhood}).`);
  };

  return (
    <div className="space-y-4">
      {/* Compact Fleet & Dispatch Readiness Strip */}
      <section
        aria-label="Fleet Readiness Summary"
        className="bg-[#FFFFFF] dark:bg-[#222925] border border-[#E6E2DA] dark:border-[#343D37] rounded-md overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4]/70 dark:bg-[#1B211E] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-[15px] font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                Dispatch Intelligence &amp; Resource Allocation
              </h1>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#5B7A8C]/35 dark:border-[#91AFC0]/40 bg-[#EBF0F4] dark:bg-[#1E2930] text-[#3B5A6E] dark:text-[#A5C2D2] text-[10.5px] font-medium">
                <ShieldCheck className="w-3 h-3" strokeWidth={1.75} />
                Explicit Officer Approval Required
              </span>
            </div>
            <p className="text-xs text-[#5C6460] dark:text-[#A6B0A9] mt-0.5">
              Multi-neighborhood allocation planner balancing inflatable boats and medical/evac teams across verified wards.
            </p>
          </div>
          <span className="font-mono-tech text-[11px] px-2.5 py-1 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#171B19] text-[#1E2321] dark:text-[#F0F1EC] self-start sm:self-auto">
            Fleet Utilization: {utilizationPct}%
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-[#E6E2DA] dark:divide-[#343D37]">
          <div className="px-3.5 py-2.5">
            <span className="block text-[10px] uppercase tracking-wider font-medium text-[#5C6460] dark:text-[#A6B0A9]">
              Available Boats
            </span>
            <span className="font-mono-tech text-base font-semibold text-[#3B5A6E] dark:text-[#91AFC0]">
              {availableBoats}
              <span className="text-xs font-normal text-[#848B87] dark:text-[#7C8780]">
                /{totalBoats}
              </span>
            </span>
          </div>

          <div className="px-3.5 py-2.5">
            <span className="block text-[10px] uppercase tracking-wider font-medium text-[#5C6460] dark:text-[#A6B0A9]">
              Available Teams
            </span>
            <span className="font-mono-tech text-base font-semibold text-[#2F5A45] dark:text-[#88A995]">
              {availableUnits.length}
              <span className="text-xs font-normal text-[#848B87] dark:text-[#7C8780]">
                /{units.length}
              </span>
            </span>
          </div>

          <div className="px-3.5 py-2.5">
            <span className="block text-[10px] uppercase tracking-wider font-medium text-[#5C6460] dark:text-[#A6B0A9]">
              Medical Units Ready
            </span>
            <span className="font-mono-tech text-base font-semibold text-[#4A6B5D] dark:text-[#88A995]">
              {availableMed}
              <span className="text-xs font-normal text-[#848B87] dark:text-[#7C8780]">
                /{totalMed}
              </span>
            </span>
          </div>

          <div className="px-3.5 py-2.5">
            <span className="block text-[10px] uppercase tracking-wider font-medium text-[#5C6460] dark:text-[#A6B0A9]">
              Recommended
            </span>
            <span className="font-mono-tech text-base font-semibold text-[#8F6114] dark:text-[#E6B96C]">
              {recommendations.length}
              <span className="text-[10.5px] font-sans font-normal text-[#5C6460] dark:text-[#A6B0A9] ml-1">
                queued
              </span>
            </span>
          </div>

          <div className="px-3.5 py-2.5">
            <span className="block text-[10px] uppercase tracking-wider font-medium text-[#5C6460] dark:text-[#A6B0A9]">
              Approved Active
            </span>
            <span className="font-mono-tech text-base font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
              {approvedDispatchesCount}
              {stagingUnitsCount > 0 && (
                <span className="text-[10.5px] font-sans font-normal text-[#5C6460] dark:text-[#A6B0A9] ml-1">
                  (+{stagingUnitsCount} camp)
                </span>
              )}
            </span>
          </div>

          <div className="px-3.5 py-2.5">
            <span className="block text-[10px] uppercase tracking-wider font-medium text-[#5C6460] dark:text-[#A6B0A9]">
              Unassigned Standby
            </span>
            <span className="font-mono-tech text-base font-semibold text-[#5C6460] dark:text-[#A6B0A9]">
              {unassignedStandbyCount}
              <span className="text-[10.5px] font-sans font-normal text-[#848B87] dark:text-[#7C8780] ml-1">
                reserve
              </span>
            </span>
          </div>
        </div>
      </section>

      {actionFeedback && (
        <div
          role="status"
          className="rounded border border-[#4A6B5D]/35 dark:border-[#88A995]/40 bg-[#E8F1EC] dark:bg-[#1F2D26] px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-[#2F5A45] dark:text-[#9CC0AA]"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            <span className="font-medium">{actionFeedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            className="underline text-[11px] cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Visual Resource Allocation Board + Allocation Balance Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <section
          aria-label="Visual Resource Allocation Board"
          className="lg:col-span-8 bg-[#FFFFFF] dark:bg-[#222925] border border-[#E6E2DA] dark:border-[#343D37] rounded-md p-4 flex flex-col"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                Visual Resource Allocation Board
              </h2>
              <p className="text-[11.5px] text-[#5C6460] dark:text-[#A6B0A9]">
                Asset-to-destination mapping with incident priority, spread role, and direct assignment controls.
              </p>
            </div>

            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'ALL', label: 'All' },
                  { id: 'BOATS', label: 'Boats' },
                  { id: 'MEDICAL', label: 'Medical' },
                  { id: 'RECOMMENDED', label: 'Recommended' },
                  { id: 'APPROVED', label: 'Approved' },
                  { id: 'UNASSIGNED', label: 'Unassigned' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setBoardFilter(tab.id)}
                  className={`px-2 py-1 rounded text-[10.5px] font-medium border transition-colors cursor-pointer ${
                    boardFilter === tab.id
                      ? 'bg-[#1E2321] border-[#1E2321] text-[#FFFFFF] dark:bg-[#F0F1EC] dark:border-[#F0F1EC] dark:text-[#171B19]'
                      : 'bg-[#FAF8F4] dark:bg-[#171B19] border-[#E6E2DA] dark:border-[#343D37] text-[#5C6460] dark:text-[#A6B0A9] hover:text-[#1E2321] dark:hover:text-[#F0F1EC]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {boardUnits.length === 0 ? (
            <div className="flex-1 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] p-6 text-center flex flex-col items-center justify-center">
              <p className="text-xs font-medium text-[#1E2321] dark:text-[#F0F1EC]">
                No rescue units match this filter
              </p>
              <button
                type="button"
                onClick={() => setBoardFilter('ALL')}
                className="mt-2 px-2.5 py-1 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#222925] text-[11px] font-medium text-[#1E2321] dark:text-[#F0F1EC] cursor-pointer"
              >
                Show All Units
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {boardUnits.map((unit) => {
                const assignedCluster = unit.assignedClusterId
                  ? clusters.find((c) => c.id === unit.assignedClusterId)
                  : null;
                const proposedRec = !assignedCluster
                  ? recommendations.find((r) => r.unitId === unit.id)
                  : null;
                const proposedCluster = proposedRec
                  ? clusters.find((c) => c.id === proposedRec.clusterId)
                  : null;
                const targetManualId =
                  manualAssignClusterByUnit[unit.id] ?? pendingClusters[0]?.id ?? '';
                const targetManualCluster = clusters.find((c) => c.id === targetManualId);

                const statusTag = assignedCluster
                  ? {
                      label: 'Approved Allocation',
                      style:
                        'bg-[#EBF0F4] text-[#3B5A6E] border-[#5B7A8C]/35 dark:bg-[#1E2930] dark:text-[#A5C2D2] dark:border-[#91AFC0]/35',
                    }
                  : unit.status === 'Dispatched'
                    ? {
                        label: 'Sector Staging',
                        style:
                          'bg-[#EBF0F4] text-[#3B5A6E] border-[#5B7A8C]/35 dark:bg-[#1E2930] dark:text-[#A5C2D2] dark:border-[#91AFC0]/35',
                      }
                    : proposedCluster
                      ? {
                          label: `Recommended Wave #${proposedRec?.rank}`,
                          style:
                            'bg-[#FEF5E4] text-[#8F6114] border-[#C18A32]/40 dark:bg-[#2B2417] dark:text-[#E6B96C] dark:border-[#D6A146]/40',
                        }
                      : {
                          label: 'Unassigned Reserve',
                          style:
                            'bg-[#E8F1EC] text-[#2F5A45] border-[#4A6B5D]/35 dark:bg-[#1F2D26] dark:text-[#9CC0AA] dark:border-[#88A995]/35',
                        };

                return (
                  <div
                    key={unit.id}
                    className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4]/55 dark:bg-[#171B19] p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 lg:gap-3"
                  >
                    {/* Source Unit Info */}
                    <div className="lg:w-[195px] shrink-0">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded bg-[#FFFFFF] dark:bg-[#222925] border border-[#E6E2DA] dark:border-[#343D37] flex items-center justify-center shrink-0">
                          {unit.type === 'Inflatable Boat' ? (
                            <Anchor
                              className="w-3.5 h-3.5 text-[#3B5A6E] dark:text-[#91AFC0]"
                              strokeWidth={1.65}
                            />
                          ) : (
                            <Stethoscope
                              className="w-3.5 h-3.5 text-[#4A6B5D] dark:text-[#88A995]"
                              strokeWidth={1.65}
                            />
                          )}
                        </span>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                              {unit.name}
                            </span>
                            <span className="font-mono-tech text-[10px] text-[#5C6460] dark:text-[#A6B0A9]">
                              {unit.id}
                            </span>
                          </div>
                          <p className="text-[10.5px] text-[#5C6460] dark:text-[#A6B0A9]">
                            {unit.type} • Base: {unit.baseZone}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Visual Flow Connector -> Destination & Incident Priority */}
                    <div className="flex-1 min-w-0 flex items-center gap-2">
                      <ArrowRight
                        className="hidden lg:block w-3.5 h-3.5 text-[#848B87] dark:text-[#7C8780] shrink-0"
                        strokeWidth={1.75}
                      />

                      {assignedCluster ? (
                        <div className="flex-1 min-w-0 rounded border border-[#5B7A8C]/35 dark:border-[#91AFC0]/35 bg-[#FFFFFF] dark:bg-[#222925] px-2.5 py-1.5 flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-mono-tech text-[11px] font-semibold text-[#1E2321] dark:text-[#F0F1EC] whitespace-nowrap shrink-0">
                                {assignedCluster.id}
                              </span>
                              <span className="text-[11px] font-medium text-[#1E2321] dark:text-[#F0F1EC] truncate">
                                {assignedCluster.neighborhood} — {assignedCluster.title}
                              </span>
                            </div>
                            <p className="text-[10px] text-[#5C6460] dark:text-[#A6B0A9] truncate">
                              Priority {assignedCluster.priorityScore} • {assignedCluster.peopleAtRisk} at risk
                            </p>
                          </div>
                          <div className="shrink-0">
                            <SeverityBadge urgency={assignedCluster.urgency} size="xs" />
                          </div>
                        </div>
                      ) : unit.status === 'Dispatched' ? (
                        <div className="flex-1 rounded border border-[#5B7A8C]/30 dark:border-[#91AFC0]/35 bg-[#FFFFFF] dark:bg-[#222925] px-2.5 py-1.5 text-[11px] text-[#3B5A6E] dark:text-[#A5C2D2]">
                          Active at <span className="font-semibold">{unit.baseZone}</span> (non-cluster relief staging)
                        </div>
                      ) : proposedCluster && proposedRec ? (
                        <div className="flex-1 min-w-0 rounded border border-[#C18A32]/40 dark:border-[#D6A146]/45 bg-[#FFFFFF] dark:bg-[#222925] px-2.5 py-1.5 flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-mono-tech text-[11px] font-semibold text-[#8F6114] dark:text-[#E6B96C] whitespace-nowrap shrink-0">
                                {proposedCluster.id}
                              </span>
                              <span className="text-[11px] font-medium text-[#1E2321] dark:text-[#F0F1EC] truncate">
                                {proposedCluster.neighborhood} — {proposedCluster.title}
                              </span>
                            </div>
                            <p className="text-[10px] text-[#5C6460] dark:text-[#A6B0A9] truncate">
                              Priority {proposedCluster.priorityScore} • Reliability {proposedCluster.reliabilityScore}/100 • {proposedCluster.peopleAtRisk} at risk
                            </p>
                          </div>
                          <div className="shrink-0">
                            <SeverityBadge urgency={proposedCluster.urgency} size="xs" />
                          </div>
                        </div>
                      ) : (
                        <div className="flex-1 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#222925] px-2.5 py-1.5 flex flex-wrap items-center gap-2">
                          <span className="text-[10.5px] font-medium text-[#2F5A45] dark:text-[#9CC0AA]">
                            Standby
                          </span>
                          {pendingClusters.length > 0 ? (
                            <select
                              aria-label={`Assign destination for ${unit.id}`}
                              value={targetManualId}
                              onChange={(e) =>
                                setManualAssignClusterByUnit((prev) => ({
                                  ...prev,
                                  [unit.id]: e.target.value,
                                }))
                              }
                              className="w-full sm:w-auto sm:flex-1 min-w-0 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] px-2 py-1 text-[11px] text-[#1E2321] dark:text-[#F0F1EC]"
                            >
                              {pendingClusters.map((pc) => (
                                <option key={pc.id} value={pc.id}>
                                  {pc.id} ({pc.neighborhood} • P:{pc.priorityScore})
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-[11px] text-[#5C6460] dark:text-[#A6B0A9]">
                              No unassigned clusters waiting
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Status Badge + Direct Action */}
                    <div className="flex items-center justify-between lg:justify-end gap-2 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded border text-[10.5px] font-medium whitespace-nowrap ${statusTag.style}`}
                      >
                        {statusTag.label}
                      </span>

                      {proposedCluster && proposedRec && (
                        <button
                          type="button"
                          onClick={() =>
                            handleApprove(
                              proposedCluster,
                              unit.id,
                              proposedRec.neighborhoodSpreadNote
                            )
                          }
                          className="px-2.5 py-1 rounded bg-[#4A6B5D] hover:bg-[#3B564A] dark:bg-[#88A995] dark:hover:bg-[#769783] dark:text-[#141916] text-[#FFFFFF] text-[10.5px] font-medium transition-colors cursor-pointer"
                        >
                          Approve
                        </button>
                      )}

                      {!assignedCluster &&
                        unit.status === 'Available' &&
                        !proposedCluster &&
                        targetManualCluster && (
                          <button
                            type="button"
                            onClick={() =>
                              handleApprove(
                                targetManualCluster,
                                unit.id,
                                `Officer manually allocated standby ${unit.name} to ${targetManualCluster.neighborhood}.`
                              )
                            }
                            className="px-2.5 py-1 rounded bg-[#4A6B5D] hover:bg-[#3B564A] dark:bg-[#88A995] dark:hover:bg-[#769783] dark:text-[#141916] text-[#FFFFFF] text-[10.5px] font-medium transition-colors cursor-pointer"
                          >
                            Assign
                          </button>
                        )}

                      {assignedCluster && onOpenClusterOnMap && (
                        <button
                          type="button"
                          onClick={() => onOpenClusterOnMap(assignedCluster.id)}
                          title="Inspect destination on Command Centre map"
                          className="p-1 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#222925] hover:bg-[#FAF8F4] dark:hover:bg-[#28302B] text-[#5C6460] dark:text-[#A6B0A9] hover:text-[#1E2321] dark:hover:text-[#F0F1EC] cursor-pointer"
                        >
                          <ExternalLink className="w-3 h-3" strokeWidth={1.65} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Fleet Allocation Comparison Visualization */}
        <section
          aria-label="Resource Allocation Balance Chart"
          className="lg:col-span-4 bg-[#FFFFFF] dark:bg-[#222925] border border-[#E6E2DA] dark:border-[#343D37] rounded-md p-4 flex flex-col justify-between"
        >
          <div>
            <h2 className="font-display text-sm font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
              Allocation Balance by Asset Class
            </h2>
            <p className="text-[11.5px] text-[#5C6460] dark:text-[#A6B0A9] mt-0.5">
              Live breakdown of officer-approved, AI-recommended, and unassigned reserve units.
            </p>
          </div>

          <div className="h-[220px] w-full my-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={comparisonChartData}
                margin={{ top: 10, right: 8, left: -20, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={isDark ? '#343D37' : '#E6E2DA'}
                  vertical={false}
                />
                <XAxis
                  dataKey="category"
                  tick={{ fontSize: 11, fill: isDark ? '#F0F1EC' : '#1E2321' }}
                  axisLine={{ stroke: isDark ? '#343D37' : '#E6E2DA' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{
                    fontSize: 10,
                    fill: isDark ? '#A6B0A9' : '#5C6460',
                    fontFamily: 'JetBrains Mono',
                  }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isDark ? '#222925' : '#FFFFFF',
                    border: `1px solid ${isDark ? '#343D37' : '#E6E2DA'}`,
                    borderRadius: '6px',
                    fontSize: '11px',
                    color: isDark ? '#F0F1EC' : '#1E2321',
                  }}
                  itemStyle={{ color: isDark ? '#F0F1EC' : '#1E2321' }}
                />
                <Legend
                  wrapperStyle={{
                    fontSize: '11px',
                    color: isDark ? '#A6B0A9' : '#5C6460',
                  }}
                />
                <Bar
                  dataKey="Approved"
                  fill={isDark ? '#91AFC0' : '#5B7A8C'}
                  radius={[3, 3, 0, 0]}
                />
                <Bar
                  dataKey="Recommended"
                  fill={isDark ? '#D6A146' : '#C18A32'}
                  radius={[3, 3, 0, 0]}
                />
                <Bar
                  dataKey="Unassigned"
                  fill={isDark ? '#88A995' : '#4A6B5D'}
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] px-3 py-2 text-[11px] text-[#5C6460] dark:text-[#A6B0A9]">
            Spread policy: Prevents assigning two boats to the same neighborhood while verified sectors wait.
          </div>
        </section>
      </div>

      {/* Explainable Recommendation Panel */}
      <section
        aria-label="Explainable AI Recommendation Panel"
        className="bg-[#FFFFFF] dark:bg-[#222925] border border-[#E6E2DA] dark:border-[#343D37] rounded-md p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
              Explainable Wave Recommendations
            </h2>
            <p className="text-[11.5px] text-[#5C6460] dark:text-[#A6B0A9]">
              Each recommendation explains asset fit, neighborhood spread, and competing wards held below. Officer approval is mandatory.
            </p>
          </div>
          <span className="font-mono-tech text-[11px] text-[#5C6460] dark:text-[#A6B0A9]">
            {recommendations.length} pending recommendations
          </span>
        </div>

        {recommendations.length === 0 ? (
          <div className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] p-5 text-center">
            <p className="text-xs font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
              No pending AI wave recommendations
            </p>
            <p className="text-[11px] text-[#5C6460] dark:text-[#A6B0A9] mt-1">
              All eligible high-reliability incidents are dispatched, awaiting field verification, or declined by officer. Use the Action Table below for manual assignment or reassignment.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {recommendations.map((rec) => {
              const cluster = clusters.find((c) => c.id === rec.clusterId);
              if (!cluster) return null;
              return (
                <div
                  key={rec.clusterId}
                  className="rounded-md border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4]/60 dark:bg-[#171B19] p-3.5 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tech text-[11px] font-semibold px-2 py-0.5 rounded bg-[#FFFFFF] dark:bg-[#222925] border border-[#E6E2DA] dark:border-[#343D37] text-[#4A6B5D] dark:text-[#88A995]">
                        WAVE #{rec.rank} • {cluster.id}
                      </span>
                      <span className="px-2 py-0.5 rounded border border-[#5B7A8C]/35 dark:border-[#91AFC0]/35 bg-[#EBF0F4] dark:bg-[#1E2930] text-[#3B5A6E] dark:text-[#A5C2D2] text-[11px] font-medium">
                        {rec.unitName}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-xs font-semibold text-[#1E2321] dark:text-[#F0F1EC] leading-snug">
                        {cluster.title}
                      </h3>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#5C6460] dark:text-[#A6B0A9]">
                        <span className="inline-flex items-center gap-1">
                          <MapPin
                            className="w-3 h-3 text-[#4A6B5D] dark:text-[#88A995]"
                            strokeWidth={1.65}
                          />
                          {cluster.neighborhood}
                        </span>
                        <SeverityBadge urgency={cluster.urgency} size="xs" />
                        <span className="font-mono-tech text-[10.5px] font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                          P:{cluster.priorityScore}
                        </span>
                        <span className="font-mono-tech text-[10.5px] font-semibold text-[#2F5A45] dark:text-[#88A995]">
                          Rel:{cluster.reliabilityScore}/100
                        </span>
                        <span className="inline-flex items-center gap-0.5 font-mono-tech text-[10.5px] text-[#1E2321] dark:text-[#F0F1EC]">
                          <Users
                            className="w-3 h-3 text-[#5B7A8C] dark:text-[#91AFC0]"
                            strokeWidth={1.65}
                          />
                          {cluster.peopleAtRisk}
                        </span>
                      </div>
                    </div>

                    <div className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#222925] p-2.5 space-y-1.5">
                      <span className="block text-[10px] uppercase tracking-wider font-semibold text-[#4A6B5D] dark:text-[#88A995]">
                        Why This Resource &amp; Sector First
                      </span>
                      <p className="text-[11px] text-[#5C6460] dark:text-[#A6B0A9] leading-relaxed">
                        {rec.reason}
                      </p>
                      <p className="text-[10.5px] font-medium text-[#2F5A45] dark:text-[#9CC0AA] pt-1 border-t border-[#E6E2DA] dark:border-[#343D37]">
                        {rec.neighborhoodSpreadNote}
                      </p>
                    </div>

                    {rec.competingIncidents.length > 0 && (
                      <div className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#222925] p-2.5">
                        <span className="block text-[10px] uppercase tracking-wider font-semibold text-[#5C6460] dark:text-[#A6B0A9] mb-1">
                          Competing Sectors Deferred
                        </span>
                        <ul className="space-y-1">
                          {rec.competingIncidents.map((comp) => (
                            <li
                              key={comp.clusterId}
                              className="text-[10.5px] text-[#5C6460] dark:text-[#A6B0A9] leading-snug"
                            >
                              <span className="font-mono-tech font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                                {comp.clusterId}
                              </span>{' '}
                              ({comp.neighborhood}, P:{comp.priorityScore}): {comp.reasonDeferred}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Officer Sign-Off Note + Explicit Approval Controls */}
                  <div className="pt-2.5 border-t border-[#E6E2DA] dark:border-[#343D37] space-y-2">
                    <input
                      type="text"
                      value={officerNotesByCluster[cluster.id] ?? ''}
                      onChange={(e) =>
                        setOfficerNotesByCluster((prev) => ({
                          ...prev,
                          [cluster.id]: e.target.value,
                        }))
                      }
                      placeholder="Optional officer sign-off note..."
                      aria-label={`Officer sign-off note for ${cluster.id}`}
                      className="w-full rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#222925] px-2.5 py-1 text-[11px] text-[#1E2321] dark:text-[#F0F1EC] placeholder:text-[#848B87] dark:placeholder:text-[#7C8780] focus:outline-none focus:border-[#4A6B5D] dark:focus:border-[#88A995]"
                    />
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          handleApprove(cluster, rec.unitId, rec.neighborhoodSpreadNote)
                        }
                        className="flex-1 px-2.5 py-1.5 rounded bg-[#4A6B5D] hover:bg-[#3B564A] dark:bg-[#88A995] dark:hover:bg-[#769783] dark:text-[#141916] text-[#FFFFFF] text-[11px] font-medium transition-colors cursor-pointer"
                      >
                        Approve Dispatch
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRejectRecommendation(cluster)}
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#222925] hover:bg-[#F8ECE8] dark:hover:bg-[#2E201C] text-[#5C6460] dark:text-[#A6B0A9] hover:text-[#9A3F29] dark:hover:text-[#E59B85] text-[11px] font-medium transition-colors cursor-pointer"
                      >
                        <XCircle className="w-3 h-3" strokeWidth={1.65} />
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRequestVerification(cluster)}
                        className="px-2 py-1.5 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#222925] hover:bg-[#FEF5E4] dark:hover:bg-[#2B2417] text-[#5C6460] dark:text-[#A6B0A9] hover:text-[#8F6114] dark:hover:text-[#E6B96C] text-[11px] font-medium transition-colors cursor-pointer"
                      >
                        Verify
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Sortable Officer Action Table (Desktop/Tablet md+) + Incident Action Cards (Mobile < md) */}
      <section className="bg-[#FFFFFF] dark:bg-[#222925] border border-[#E6E2DA] dark:border-[#343D37] rounded-md overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E6E2DA] dark:border-[#343D37] flex flex-wrap items-center justify-between gap-2 bg-[#FAF8F4]/70 dark:bg-[#1B211E]">
          <h2 className="font-display text-sm font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
            All Incidents — Officer Action &amp; Reassignment
          </h2>
          <span className="hidden md:inline text-[11px] text-[#5C6460] dark:text-[#A6B0A9]">
            Click column headers to sort
          </span>
          <div className="flex md:hidden items-center gap-1.5 text-[11px]">
            <span className="text-[#5C6460] dark:text-[#A6B0A9]">Sort:</span>
            {(
              [
                { id: 'priorityScore', label: 'Priority' },
                { id: 'reliabilityScore', label: 'Reliability' },
                { id: 'peopleAtRisk', label: 'At Risk' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => toggleSort(opt.id)}
                className={`px-2 py-0.5 rounded border text-[10.5px] font-medium cursor-pointer ${
                  sortBy === opt.id
                    ? 'bg-[#1E2321] border-[#1E2321] text-[#FFFFFF] dark:bg-[#F0F1EC] dark:border-[#F0F1EC] dark:text-[#171B19]'
                    : 'bg-[#FFFFFF] dark:bg-[#171B19] border-[#E6E2DA] dark:border-[#343D37] text-[#5C6460] dark:text-[#A6B0A9]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Mobile Incident Cards (< md) */}
        <div className="md:hidden divide-y divide-[#E6E2DA] dark:divide-[#343D37]">
          {sortedTableClusters.map((cluster) => {
            const isHighlighted = cluster.id === highlightedClusterId;
            const chosenUnitId = getChosenUnitId(cluster);
            const isDispatched =
              cluster.status === 'Approved / Dispatched' && cluster.assignedUnitId;
            const hasActiveRec = recommendations.some((r) => r.clusterId === cluster.id);

            return (
              <div
                key={`mobile-${cluster.id}`}
                className={`p-3.5 space-y-2.5 ${
                  isHighlighted
                    ? 'bg-[#E8F1EC]/35 dark:bg-[#1F2D26]/50'
                    : 'bg-[#FFFFFF] dark:bg-[#222925]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono-tech text-xs font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                        {cluster.id}
                      </span>
                      <span className="text-[11px] text-[#5C6460] dark:text-[#A6B0A9]">
                        {cluster.neighborhood}
                      </span>
                      {onOpenClusterOnMap && (
                        <button
                          type="button"
                          onClick={() => onOpenClusterOnMap(cluster.id)}
                          className="text-[10.5px] font-medium text-[#4A6B5D] dark:text-[#88A995] hover:underline cursor-pointer"
                        >
                          Map ↗
                        </button>
                      )}
                    </div>
                    <h3 className="mt-0.5 text-xs font-semibold text-[#1E2321] dark:text-[#F0F1EC] leading-snug">
                      {cluster.title}
                    </h3>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <SeverityBadge urgency={cluster.urgency} size="xs" />
                  <StatusBadge status={cluster.status} size="xs" />
                  {cluster.contradictions.length > 0 && (
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#9A3F29] dark:text-[#E59B85]">
                      <AlertTriangle className="w-3 h-3 shrink-0" strokeWidth={1.75} />
                      Contradiction unresolved
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] px-2.5 py-2 text-xs">
                  <div>
                    <span className="block text-[9.5px] uppercase tracking-wider text-[#5C6460] dark:text-[#A6B0A9]">
                      Priority
                    </span>
                    <span className="font-mono-tech font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                      {cluster.priorityScore}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[9.5px] uppercase tracking-wider text-[#5C6460] dark:text-[#A6B0A9]">
                      Reliability
                    </span>
                    <span
                      className={`font-mono-tech font-semibold ${
                        cluster.reliabilityScore >= 75
                          ? 'text-[#2F5A45] dark:text-[#88A995]'
                          : cluster.reliabilityScore >= 55
                            ? 'text-[#8F6114] dark:text-[#E6B96C]'
                            : 'text-[#B85D43] dark:text-[#D17B62]'
                      }`}
                    >
                      {cluster.reliabilityScore}/100
                    </span>
                  </div>
                  <div>
                    <span className="block text-[9.5px] uppercase tracking-wider text-[#5C6460] dark:text-[#A6B0A9]">
                      At Risk
                    </span>
                    <span className="font-mono-tech font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                      {cluster.peopleAtRisk}
                      {cluster.vulnerableCount > 0 && (
                        <span className="font-sans text-[10px] font-normal text-[#8F6114] dark:text-[#E6B96C] ml-1">
                          ({cluster.vulnerableCount}v)
                        </span>
                      )}
                    </span>
                  </div>
                </div>

                {/* Resource Assignment Selector */}
                <div>
                  {isDispatched ? (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#EBF0F4] dark:bg-[#1E2930] border border-[#5B7A8C]/30 dark:border-[#91AFC0]/35 text-[#3B5A6E] dark:text-[#A5C2D2] text-[11px] font-medium w-full">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.65} />
                      <span className="truncate">Assigned: {cluster.assignedUnitLabel}</span>
                    </div>
                  ) : availableUnits.length > 0 ? (
                    <select
                      aria-label={`Mobile select rescue unit for ${cluster.id}`}
                      value={chosenUnitId}
                      onChange={(e) =>
                        setSelectedUnitsByCluster((prev) => ({
                          ...prev,
                          [cluster.id]: e.target.value,
                        }))
                      }
                      className="w-full min-w-0 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#171B19] px-2.5 py-1.5 text-xs text-[#1E2321] dark:text-[#F0F1EC] focus:outline-none focus:border-[#4A6B5D] dark:focus:border-[#88A995]"
                    >
                      {availableUnits.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    dispatchedUnits.length > 0 && (
                      <select
                        aria-label={`Mobile select deployed unit to reassign to ${cluster.id}`}
                        value={
                          reassignTargetByCluster[cluster.id] ?? dispatchedUnits[0]?.id
                        }
                        onChange={(e) =>
                          setReassignTargetByCluster((prev) => ({
                            ...prev,
                            [cluster.id]: e.target.value,
                          }))
                        }
                        className="w-full min-w-0 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#171B19] px-2.5 py-1.5 text-xs text-[#1E2321] dark:text-[#F0F1EC]"
                      >
                        {dispatchedUnits.map((u) => (
                          <option key={u.id} value={u.id}>
                            Reassign {u.name} (from {u.assignedClusterId})
                          </option>
                        ))}
                      </select>
                    )
                  )}
                </div>

                {/* Accessible Officer Action Buttons */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {!isDispatched && availableUnits.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleApprove(cluster, chosenUnitId)}
                      className="flex-1 min-w-[120px] px-2.5 py-1.5 rounded bg-[#4A6B5D] hover:bg-[#3B564A] dark:bg-[#88A995] dark:hover:bg-[#769783] dark:text-[#141916] text-[#FFFFFF] text-[11px] font-medium transition-colors cursor-pointer"
                    >
                      Approve Dispatch
                    </button>
                  )}

                  {!isDispatched && dispatchedUnits.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleReassign(cluster)}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#171B19] hover:bg-[#EBF0F4] dark:hover:bg-[#1E2930] text-[#3B5A6E] dark:text-[#A5C2D2] text-[11px] font-medium transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" strokeWidth={1.65} />
                      Reassign
                    </button>
                  )}

                  {hasActiveRec && (
                    <button
                      type="button"
                      onClick={() => handleRejectRecommendation(cluster)}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#171B19] hover:bg-[#F8ECE8] dark:hover:bg-[#2E201C] text-[#9A3F29] dark:text-[#E59B85] text-[11px] font-medium transition-colors cursor-pointer"
                    >
                      <XCircle className="w-3 h-3" strokeWidth={1.65} />
                      Reject
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleRequestVerification(cluster)}
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#171B19] hover:bg-[#FEF5E4] dark:hover:bg-[#2B2417] text-[#8F6114] dark:text-[#E6B96C] text-[11px] font-medium transition-colors cursor-pointer"
                  >
                    <HelpCircle className="w-3 h-3" strokeWidth={1.65} />
                    Verify
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop / Tablet Action Table (md+) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] text-[10.5px] uppercase tracking-wider text-[#5C6460] dark:text-[#A6B0A9]">
                <th className="py-2.5 px-4 font-semibold">Incident</th>
                <th className="py-2.5 px-3 font-semibold">Severity &amp; Status</th>
                <th className="py-2.5 px-3 font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleSort('priorityScore')}
                    className="inline-flex items-center gap-1 hover:text-[#1E2321] dark:hover:text-[#F0F1EC] cursor-pointer"
                  >
                    Priority
                    <ArrowUpDown className="w-3 h-3" strokeWidth={1.65} />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleSort('reliabilityScore')}
                    className="inline-flex items-center gap-1 hover:text-[#1E2321] dark:hover:text-[#F0F1EC] cursor-pointer"
                  >
                    Reliability
                    <ArrowUpDown className="w-3 h-3" strokeWidth={1.65} />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleSort('peopleAtRisk')}
                    className="inline-flex items-center gap-1 hover:text-[#1E2321] dark:hover:text-[#F0F1EC] cursor-pointer"
                  >
                    At Risk
                    <ArrowUpDown className="w-3 h-3" strokeWidth={1.65} />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-semibold">Resource Assignment</th>
                <th className="py-2.5 px-4 font-semibold text-right">Officer Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E2DA] dark:divide-[#343D37] text-xs">
              {sortedTableClusters.map((cluster) => {
                const isHighlighted = cluster.id === highlightedClusterId;
                const chosenUnitId = getChosenUnitId(cluster);
                const isDispatched =
                  cluster.status === 'Approved / Dispatched' && cluster.assignedUnitId;

                return (
                  <tr
                    key={cluster.id}
                    className={
                      isHighlighted
                        ? 'bg-[#E8F1EC]/40 dark:bg-[#1F2D26]/60'
                        : 'hover:bg-[#FAF8F4]/70 dark:hover:bg-[#28302B]'
                    }
                  >
                    <td className="py-3 px-4 align-top max-w-[260px]">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="font-mono-tech font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                          {cluster.id}
                        </span>
                        <span className="text-[11px] text-[#5C6460] dark:text-[#A6B0A9]">
                          {cluster.neighborhood}
                        </span>
                        {onOpenClusterOnMap && (
                          <button
                            type="button"
                            onClick={() => onOpenClusterOnMap(cluster.id)}
                            className="text-[10.5px] text-[#4A6B5D] dark:text-[#88A995] hover:underline cursor-pointer"
                          >
                            Map ↗
                          </button>
                        )}
                      </div>
                      <p className="font-medium text-[#1E2321] dark:text-[#F0F1EC] leading-snug">
                        {cluster.title}
                      </p>
                      {cluster.contradictions.length > 0 && (
                        <p className="mt-1 inline-flex items-center gap-1 text-[10.5px] text-[#9A3F29] dark:text-[#E59B85]">
                          <AlertTriangle className="w-3 h-3 shrink-0" strokeWidth={1.75} />
                          Contradiction unresolved
                        </p>
                      )}
                    </td>

                    <td className="py-3 px-3 align-top">
                      <div className="flex flex-col items-start gap-1">
                        <SeverityBadge urgency={cluster.urgency} size="xs" />
                        <StatusBadge status={cluster.status} size="xs" />
                      </div>
                    </td>

                    <td className="py-3 px-3 align-top font-mono-tech font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                      {cluster.priorityScore}
                    </td>

                    <td className="py-3 px-3 align-top font-mono-tech font-semibold">
                      <span
                        className={
                          cluster.reliabilityScore >= 75
                            ? 'text-[#2F5A45] dark:text-[#88A995]'
                            : cluster.reliabilityScore >= 55
                              ? 'text-[#8F6114] dark:text-[#E6B96C]'
                              : 'text-[#B85D43] dark:text-[#D17B62]'
                        }
                      >
                        {cluster.reliabilityScore}/100
                      </span>
                    </td>

                    <td className="py-3 px-3 align-top text-[#1E2321] dark:text-[#F0F1EC]">
                      <span className="font-mono-tech font-medium">{cluster.peopleAtRisk}</span>
                      {cluster.vulnerableCount > 0 && (
                        <span className="block text-[10.5px] text-[#8F6114] dark:text-[#E6B96C]">
                          {cluster.vulnerableCount} vulnerable
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-3 align-top">
                      {isDispatched ? (
                        <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-[#EBF0F4] dark:bg-[#1E2930] border border-[#5B7A8C]/30 dark:border-[#91AFC0]/35 text-[#3B5A6E] dark:text-[#A5C2D2] text-[11px] font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.65} />
                          {cluster.assignedUnitLabel}
                        </span>
                      ) : availableUnits.length > 0 ? (
                        <select
                          aria-label={`Select rescue unit for ${cluster.id}`}
                          value={chosenUnitId}
                          onChange={(e) =>
                            setSelectedUnitsByCluster((prev) => ({
                              ...prev,
                              [cluster.id]: e.target.value,
                            }))
                          }
                          className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#171B19] px-2 py-1 text-xs text-[#1E2321] dark:text-[#F0F1EC] focus:outline-none focus:border-[#4A6B5D] dark:focus:border-[#88A995]"
                        >
                          {availableUnits.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <div className="space-y-1">
                          <span className="block text-[10.5px] text-[#8F6114] dark:text-[#E6B96C]">
                            Reassign active unit:
                          </span>
                          {dispatchedUnits.length > 0 && (
                            <select
                              aria-label={`Select deployed unit to reassign to ${cluster.id}`}
                              value={
                                reassignTargetByCluster[cluster.id] ?? dispatchedUnits[0]?.id
                              }
                              onChange={(e) =>
                                setReassignTargetByCluster((prev) => ({
                                  ...prev,
                                  [cluster.id]: e.target.value,
                                }))
                              }
                              className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#171B19] px-2 py-1 text-xs text-[#1E2321] dark:text-[#F0F1EC]"
                            >
                              {dispatchedUnits.map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.name} (from {u.assignedClusterId})
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-4 align-top text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        {!isDispatched && availableUnits.length > 0 && (
                          <button
                            type="button"
                            onClick={() => handleApprove(cluster, chosenUnitId)}
                            className="px-2.5 py-1 rounded bg-[#4A6B5D] hover:bg-[#3B564A] dark:bg-[#88A995] dark:hover:bg-[#769783] dark:text-[#141916] text-[#FFFFFF] text-[11px] font-medium transition-colors cursor-pointer"
                          >
                            Approve Dispatch
                          </button>
                        )}

                        {!isDispatched && dispatchedUnits.length > 0 && (
                          <button
                            type="button"
                            onClick={() => handleReassign(cluster)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#171B19] hover:bg-[#EBF0F4] dark:hover:bg-[#1E2930] text-[#3B5A6E] dark:text-[#A5C2D2] text-[11px] font-medium transition-colors cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" strokeWidth={1.65} />
                            Reassign
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleRequestVerification(cluster)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#171B19] hover:bg-[#FEF5E4] dark:hover:bg-[#2B2417] text-[#8F6114] dark:text-[#E6B96C] text-[11px] font-medium transition-colors cursor-pointer"
                        >
                          <HelpCircle className="w-3 h-3" strokeWidth={1.65} />
                          Verify
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Officer Decision Timeline */}
      <section
        aria-label="Officer Decision Timeline"
        className="bg-[#FFFFFF] dark:bg-[#222925] border border-[#E6E2DA] dark:border-[#343D37] rounded-md p-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <ClipboardList
              className="w-4 h-4 text-[#4A6B5D] dark:text-[#88A995]"
              strokeWidth={1.65}
            />
            <div>
              <h2 className="font-display text-sm font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                Officer Decision Timeline
              </h2>
              <p className="text-[11px] text-[#5C6460] dark:text-[#A6B0A9]">
                Chronological human-in-the-loop audit trail ({decisionLog.length} actions logged)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1">
            {(
              [
                { id: 'ALL', label: 'All' },
                { id: 'Approved Dispatch', label: 'Approved' },
                { id: 'Reassigned Resource', label: 'Reassigned' },
                { id: 'Rejected Recommendation', label: 'Rejected' },
                { id: 'Requested Verification', label: 'Verification' },
                { id: 'Resolved Contradiction', label: 'Resolved' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTimelineFilter(f.id)}
                className={`px-2 py-0.5 rounded text-[10.5px] font-medium border transition-colors cursor-pointer ${
                  timelineFilter === f.id
                    ? 'bg-[#1E2321] border-[#1E2321] text-[#FFFFFF] dark:bg-[#F0F1EC] dark:border-[#F0F1EC] dark:text-[#171B19]'
                    : 'bg-[#FAF8F4] dark:bg-[#171B19] border-[#E6E2DA] dark:border-[#343D37] text-[#5C6460] dark:text-[#A6B0A9] hover:text-[#1E2321] dark:hover:text-[#F0F1EC]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filteredTimeline.length === 0 ? (
          <div className="py-6 text-center text-xs text-[#5C6460] dark:text-[#A6B0A9] rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19]">
            No officer decision records match the selected filter.
          </div>
        ) : (
          <div className="relative pl-5 space-y-3 before:content-[''] before:absolute before:left-[9px] before:top-2 before:bottom-2 before:w-px before:bg-[#E6E2DA] dark:before:bg-[#343D37]">
            {filteredTimeline.map((entry) => {
              const dotTone =
                entry.officerAction === 'Approved Dispatch'
                  ? 'bg-[#5B7A8C] dark:bg-[#91AFC0] border-[#FFFFFF] dark:border-[#222925]'
                  : entry.officerAction === 'Reassigned Resource'
                    ? 'bg-[#4A6B5D] dark:bg-[#88A995] border-[#FFFFFF] dark:border-[#222925]'
                    : entry.officerAction === 'Rejected Recommendation'
                      ? 'bg-[#B85D43] dark:bg-[#D17B62] border-[#FFFFFF] dark:border-[#222925]'
                      : entry.officerAction === 'Resolved Contradiction'
                        ? 'bg-[#2F5A45] dark:bg-[#88A995] border-[#FFFFFF] dark:border-[#222925]'
                        : 'bg-[#C18A32] dark:bg-[#D6A146] border-[#FFFFFF] dark:border-[#222925]';

              const badgeTone =
                entry.officerAction === 'Approved Dispatch'
                  ? 'bg-[#EBF0F4] text-[#3B5A6E] dark:bg-[#1E2930] dark:text-[#A5C2D2]'
                  : entry.officerAction === 'Reassigned Resource'
                    ? 'bg-[#E8F1EC] text-[#2F5A45] dark:bg-[#1F2D26] dark:text-[#9CC0AA]'
                    : entry.officerAction === 'Rejected Recommendation'
                      ? 'bg-[#F8ECE8] text-[#9A3F29] dark:bg-[#2E201C] dark:text-[#E59B85]'
                      : entry.officerAction === 'Resolved Contradiction'
                        ? 'bg-[#E8F1EC] text-[#2F5A45] dark:bg-[#1F2D26] dark:text-[#9CC0AA]'
                        : 'bg-[#FEF5E4] text-[#8F6114] dark:bg-[#2B2417] dark:text-[#E6B96C]';

              return (
                <div key={entry.id} className="relative">
                  <span
                    className={`absolute -left-5 top-1.5 w-3 h-3 rounded-full border-2 ring-1 ring-[#E6E2DA] dark:ring-[#343D37] ${dotTone}`}
                    aria-hidden="true"
                  />
                  <div className="rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4]/60 dark:bg-[#171B19] px-3 py-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-tech text-[10.5px] font-semibold text-[#5C6460] dark:text-[#A6B0A9]">
                          {entry.timestamp}
                        </span>
                        <span className={`px-2 py-0.5 rounded text-[10.5px] font-medium ${badgeTone}`}>
                          {entry.officerAction}
                        </span>
                        {entry.actor && (
                          <span className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#222925] text-[#4A6B5D] dark:text-[#88A995]">
                            {entry.actor}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenClusterOnMap?.(entry.clusterId)}
                          className="font-mono-tech text-[11px] font-semibold text-[#1E2321] dark:text-[#F0F1EC] hover:text-[#4A6B5D] dark:hover:text-[#88A995] hover:underline cursor-pointer"
                        >
                          {entry.clusterId}
                        </button>
                        <span className="text-[11px] text-[#5C6460] dark:text-[#A6B0A9]">
                          {entry.clusterTitle}
                        </span>
                        {entry.unitName && (
                          <span className="font-mono-tech text-[10.5px] px-1.5 py-0.5 rounded bg-[#FFFFFF] dark:bg-[#222925] border border-[#E6E2DA] dark:border-[#343D37] text-[#3B5A6E] dark:text-[#A5C2D2]">
                            {entry.unitName}
                          </span>
                        )}
                      </div>
                      <span className="font-mono-tech text-[10px] text-[#848B87] dark:text-[#7C8780]">
                        {entry.id}
                      </span>
                    </div>
                    <p className="mt-1 text-[11.5px] text-[#5C6460] dark:text-[#A6B0A9] leading-relaxed">
                      {entry.note}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-3 pt-3 border-t border-[#E6E2DA] dark:border-[#343D37] flex items-center gap-2 text-[11px] text-[#5C6460] dark:text-[#A6B0A9]">
          <ShieldAlert
            className="w-3.5 h-3.5 text-[#4A6B5D] dark:text-[#88A995] shrink-0"
            strokeWidth={1.65}
          />
          <span>
            Audit safeguard: All unit commitments require explicit human officer sign-off and remain persisted for shift handover.
          </span>
        </div>
      </section>
    </div>
  );
};
