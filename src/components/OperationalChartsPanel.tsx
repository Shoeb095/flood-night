import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, AlertTriangle, CheckCircle2, MapPin } from 'lucide-react';
import { useFlood } from '../context/FloodContext';
import type { IncidentCluster, UrgencyLevel } from '../types/flood';
import { buildDispatchRecommendations } from '../utils/triageLogic';
import { ReliabilityGauge } from './ReliabilityGauge';

interface OperationalChartsPanelProps {
  selectedCluster: IncidentCluster | null;
  onSelectCluster: (clusterId: string) => void;
}

function parseMinutes(ts: string): number {
  const match = ts.match(/(\d{2}):(\d{2})/);
  if (!match) return 23 * 60 + 55;
  const hh = parseInt(match[1], 10);
  const mm = parseInt(match[2], 10);
  const normalizedHour = hh < 6 ? hh + 24 : hh;
  return normalizedHour * 60 + mm;
}

function formatSlotLabel(startMin: number): string {
  const hh = Math.floor(startMin / 60) % 24;
  const mm = startMin % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export const OperationalChartsPanel: React.FC<OperationalChartsPanelProps> = ({
  selectedCluster,
  onSelectCluster,
}) => {
  const {
    clusters,
    unverifiedReports,
    units,
    rejectedRecommendationClusterIds,
  } = useFlood();

  const [reliabilityMode, setReliabilityMode] = useState<'selected' | 'fleet'>('selected');

  // 1. Severity Distribution
  const severityData = useMemo(() => {
    const levels: Array<{ level: UrgencyLevel; color: string }> = [
      { level: 'Critical', color: '#B85D43' },
      { level: 'High', color: '#C18A32' },
      { level: 'Moderate', color: '#5B7A8C' },
      { level: 'Low', color: '#4A6B5D' },
    ];
    return levels.map((item) => {
      const matching = clusters.filter((c) => c.urgency === item.level);
      return {
        level: item.level,
        count: matching.length,
        people: matching.reduce((sum, c) => sum + c.peopleAtRisk, 0),
        color: item.color,
      };
    });
  }, [clusters]);

  // 2. Incoming Report Activity Timeline (15-min buckets)
  const activitySeries = useMemo(() => {
    const allReports = [
      ...clusters.flatMap((c) => c.reports.map((r) => ({ ts: r.timestamp, seeded: r.isSeeded }))),
      ...unverifiedReports.map((u) => ({ ts: u.timestamp, seeded: u.isSeeded })),
    ];
    if (allReports.length === 0) return [];

    const mins = allReports.map((r) => parseMinutes(r.ts));
    const minBucket = Math.floor(Math.min(...mins) / 15) * 15;
    const maxBucket = Math.floor(Math.max(...mins) / 15) * 15;

    const buckets: Array<{ slot: string; total: number; live: number }> = [];
    for (let t = minBucket; t <= maxBucket; t += 15) {
      const slotReports = allReports.filter((r) => {
        const m = parseMinutes(r.ts);
        return m >= t && m < t + 15;
      });
      buckets.push({
        slot: formatSlotLabel(t),
        total: slotReports.length,
        live: slotReports.filter((r) => !r.seeded).length,
      });
    }
    return buckets;
  }, [clusters, unverifiedReports]);

  // 3. Reliability Score Breakdown (selected vs fleet mean)
  const reliabilityStats = useMemo(() => {
    if (reliabilityMode === 'selected' && selectedCluster) {
      return {
        label: `${selectedCluster.id} • ${selectedCluster.neighborhood}`,
        score: selectedCluster.reliabilityScore,
        breakdown: selectedCluster.reliabilityBreakdown,
      };
    }
    const count = Math.max(1, clusters.length);
    const avg = (fn: (c: IncidentCluster) => number) =>
      Math.round(clusters.reduce((acc, c) => acc + fn(c), 0) / count);

    return {
      label: `Fleet Mean (${clusters.length} clusters)`,
      score: avg((c) => c.reliabilityScore),
      breakdown: {
        corroboration: avg((c) => c.reliabilityBreakdown.corroboration),
        specificity: avg((c) => c.reliabilityBreakdown.specificity),
        consistency: avg((c) => c.reliabilityBreakdown.consistency),
        recency: avg((c) => c.reliabilityBreakdown.recency),
      },
    };
  }, [clusters, selectedCluster, reliabilityMode]);

  // 4. Resource Utilization
  const resourceSeries = useMemo(() => {
    const recs = buildDispatchRecommendations(clusters, units, rejectedRecommendationClusterIds);
    const boatRecs = recs.filter((r) => r.unitType === 'Inflatable Boat').length;
    const medRecs = recs.filter((r) => r.unitType === 'Medical / Evac Team').length;

    const boatsDispatched = units.filter(
      (u) => u.type === 'Inflatable Boat' && u.status === 'Dispatched'
    ).length;
    const boatsAvail = units.filter(
      (u) => u.type === 'Inflatable Boat' && u.status === 'Available'
    ).length;

    const medDispatched = units.filter(
      (u) => u.type === 'Medical / Evac Team' && u.status === 'Dispatched'
    ).length;
    const medAvail = units.filter(
      (u) => u.type === 'Medical / Evac Team' && u.status === 'Available'
    ).length;

    return [
      {
        group: 'Boats',
        Approved: boatsDispatched,
        Recommended: boatRecs,
        Standby: Math.max(0, boatsAvail - boatRecs),
      },
      {
        group: 'Med/Evac',
        Approved: medDispatched,
        Recommended: medRecs,
        Standby: Math.max(0, medAvail - medRecs),
      },
    ];
  }, [clusters, units, rejectedRecommendationClusterIds]);

  // 5. Geographic Incident Distribution (by Neighborhood / Cluster)
  const geographicData = useMemo(() => {
    return [...clusters]
      .sort((a, b) => b.peopleAtRisk - a.peopleAtRisk)
      .map((c) => {
        const shortName = c.neighborhood.replace(/\s+Corridor$/i, '');
        return {
          clusterId: c.id,
          neighborhood:
            shortName.length > 13 ? `${shortName.slice(0, 12)}…` : shortName,
          fullNeighborhood: c.neighborhood,
          peopleAtRisk: c.peopleAtRisk,
          vulnerable: c.vulnerableCount,
          priority: c.priorityScore,
          fill:
            c.id === selectedCluster?.id
              ? '#1E2321'
              : c.urgency === 'Critical'
                ? '#B85D43'
                : c.urgency === 'High'
                  ? '#C18A32'
                  : c.urgency === 'Moderate'
                    ? '#5B7A8C'
                    : '#4A6B5D',
        };
      });
  }, [clusters, selectedCluster]);

  // 6. Contradiction Comparison & Consistency Matrix
  const consistencyData = useMemo(() => {
    return [...clusters]
      .sort((a, b) => a.reliabilityBreakdown.consistency - b.reliabilityBreakdown.consistency)
      .map((c) => ({
        clusterId: c.id,
        neighborhood: c.neighborhood,
        consistency: c.reliabilityBreakdown.consistency,
        hasContradiction: c.contradictions.length > 0 || c.status === 'Contradiction Flagged',
      }));
  }, [clusters]);

  const flaggedClusters = useMemo(
    () =>
      clusters.filter(
        (c) => c.contradictions.length > 0 || c.status === 'Contradiction Flagged'
      ),
    [clusters]
  );

  return (
    <section
      aria-label="Operational Telemetry & Intelligence Visualizations"
      className="mt-4 bg-[#FFFFFF] border border-[#E6E2DA] rounded-md overflow-hidden"
    >
      <div className="px-4 py-2.5 border-b border-[#E6E2DA] bg-[#FAF8F4]/70 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="w-3.5 h-3.5 text-[#4A6B5D]" strokeWidth={1.75} />
          <h2 className="font-display text-xs font-semibold text-[#1E2321] tracking-tight">
            Operational Intelligence Telemetry
          </h2>
          <span className="text-[11px] text-[#5C6460]">
            Computed from live clusters, incoming timestamps &amp; fleet assignments
          </span>
        </div>
        {selectedCluster && (
          <span className="inline-flex items-center gap-1 text-[11px] font-mono-tech text-[#2F5A45] bg-[#E8F1EC] border border-[#4A6B5D]/25 px-2 py-0.5 rounded">
            <MapPin className="w-3 h-3" strokeWidth={1.75} />
            Synced: {selectedCluster.id} ({selectedCluster.neighborhood})
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#E6E2DA]">
        {/* 1. Incident Severity Distribution */}
        <div className="p-4 border-b border-[#E6E2DA]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] uppercase tracking-wider font-semibold text-[#5C6460]">
              1. Severity Distribution
            </span>
            <span className="font-mono-tech text-[11px] text-[#5C6460]">
              {clusters.length} clusters
            </span>
          </div>
          <div className="h-[135px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={severityData}
                margin={{ top: 6, right: 8, left: -24, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E6E2DA" vertical={false} />
                <XAxis
                  dataKey="level"
                  tick={{ fontSize: 10.5, fill: '#5C6460' }}
                  axisLine={{ stroke: '#E6E2DA' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 10, fill: '#5C6460', fontFamily: 'JetBrains Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: unknown, _name: unknown, entry: { payload?: { people?: number } }) => [
                    `${value} clusters (${entry?.payload?.people ?? 0} people at risk)`,
                    'Count',
                  ]}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E6E2DA',
                    borderRadius: '6px',
                    fontSize: '11px',
                  }}
                />
                <Bar dataKey="count" radius={[3, 3, 0, 0]} maxBarSize={36}>
                  {severityData.map((item) => (
                    <Cell key={item.level} fill={item.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 2. Incoming Report Activity Timeline */}
        <div className="p-4 border-b border-[#E6E2DA]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] uppercase tracking-wider font-semibold text-[#5C6460]">
              2. Report Activity Timeline (15m)
            </span>
            <span className="font-mono-tech text-[11px] text-[#4A6B5D]">
              {clusters.reduce((s, c) => s + c.reports.length, 0) + unverifiedReports.length} reports
            </span>
          </div>
          <div className="h-[135px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={activitySeries}
                margin={{ top: 6, right: 16, left: -24, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E6E2DA" vertical={false} />
                <XAxis
                  dataKey="slot"
                  tick={{ fontSize: 10, fill: '#5C6460', fontFamily: 'JetBrains Mono' }}
                  axisLine={{ stroke: '#E6E2DA' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 10, fill: '#5C6460', fontFamily: 'JetBrains Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E6E2DA',
                    borderRadius: '6px',
                    fontSize: '11px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="total"
                  name="Total Reports"
                  stroke="#4A6B5D"
                  strokeWidth={2}
                  fill="#E8F1EC"
                />
                <Area
                  type="monotone"
                  dataKey="live"
                  name="Live Intake"
                  stroke="#5B7A8C"
                  strokeWidth={1.75}
                  fill="#EBF0F4"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 3. Reliability Score Breakdown */}
        <div className="p-4 border-b border-[#E6E2DA]">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span className="text-[11px] uppercase tracking-wider font-semibold text-[#5C6460]">
              3. Reliability Breakdown
            </span>
            <div className="inline-flex rounded border border-[#E6E2DA] bg-[#FAF8F4] p-0.5 text-[10px]">
              <button
                type="button"
                onClick={() => setReliabilityMode('selected')}
                className={`px-1.5 py-0.5 rounded cursor-pointer ${
                  reliabilityMode === 'selected'
                    ? 'bg-[#FFFFFF] text-[#1E2321] font-semibold'
                    : 'text-[#5C6460]'
                }`}
              >
                Selected
              </button>
              <button
                type="button"
                onClick={() => setReliabilityMode('fleet')}
                className={`px-1.5 py-0.5 rounded cursor-pointer ${
                  reliabilityMode === 'fleet'
                    ? 'bg-[#FFFFFF] text-[#1E2321] font-semibold'
                    : 'text-[#5C6460]'
                }`}
              >
                Fleet Avg
              </button>
            </div>
          </div>
          <p className="font-mono-tech text-[11px] text-[#2F5A45] mb-2 truncate">
            {reliabilityStats.label}
          </p>
          <ReliabilityGauge
            score={reliabilityStats.score}
            breakdown={reliabilityStats.breakdown}
            compact
          />
        </div>

        {/* 4. Resource Utilization */}
        <div className="p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] uppercase tracking-wider font-semibold text-[#5C6460]">
              4. Resource Utilization
            </span>
            <span className="font-mono-tech text-[11px] text-[#3B5A6E]">
              {units.filter((u) => u.status === 'Dispatched').length}/{units.length} active
            </span>
          </div>
          <div className="h-[135px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={resourceSeries}
                layout="vertical"
                margin={{ top: 6, right: 12, left: 2, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E6E2DA" horizontal={false} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fontSize: 10, fill: '#5C6460', fontFamily: 'JetBrains Mono' }}
                  axisLine={{ stroke: '#E6E2DA' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="group"
                  width={62}
                  tick={{ fontSize: 11, fill: '#1E2321' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E6E2DA',
                    borderRadius: '6px',
                    fontSize: '11px',
                  }}
                />
                <Bar dataKey="Approved" stackId="a" fill="#5B7A8C" />
                <Bar dataKey="Recommended" stackId="a" fill="#C18A32" />
                <Bar dataKey="Standby" stackId="a" fill="#4A6B5D" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 flex items-center gap-3 text-[10px] text-[#5C6460]">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-sm bg-[#5B7A8C]" /> Approved
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-sm bg-[#C18A32]" /> Recommended
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-sm bg-[#4A6B5D]" /> Unassigned
            </span>
          </div>
        </div>

        {/* 5. Geographic Incident Distribution */}
        <div className="p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] uppercase tracking-wider font-semibold text-[#5C6460]">
              5. Geographic Exposure (At Risk)
            </span>
            <span className="text-[10.5px] text-[#848B87]">Click bar to focus</span>
          </div>
          <div className="h-[150px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={geographicData}
                layout="vertical"
                margin={{ top: 2, right: 12, left: 4, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E6E2DA" horizontal={false} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fontSize: 10, fill: '#5C6460', fontFamily: 'JetBrains Mono' }}
                  axisLine={{ stroke: '#E6E2DA' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="neighborhood"
                  width={84}
                  interval={0}
                  tick={{ fontSize: 10.5, fill: '#1E2321' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: unknown, _name: unknown, entry: { payload?: { fullNeighborhood?: string; priority?: number } }) => [
                    `${value} people (Priority ${entry?.payload?.priority ?? 0})`,
                    entry?.payload?.fullNeighborhood ?? 'Sector',
                  ]}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E6E2DA',
                    borderRadius: '6px',
                    fontSize: '11px',
                  }}
                />
                <Bar
                  dataKey="peopleAtRisk"
                  radius={[0, 3, 3, 0]}
                  cursor="pointer"
                >
                  {geographicData.map((entry) => (
                    <Cell
                      key={entry.clusterId}
                      fill={entry.fill}
                      onClick={() => onSelectCluster(entry.clusterId)}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 6. Contradiction Comparison & Consistency Audit */}
        <div className="p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] uppercase tracking-wider font-semibold text-[#5C6460]">
                6. Contradiction &amp; Consistency
              </span>
              <span
                className={`font-mono-tech text-[10.5px] ${
                  flaggedClusters.length > 0 ? 'text-[#9A3F29] font-semibold' : 'text-[#2F5A45]'
                }`}
              >
                {flaggedClusters.length} flagged
              </span>
            </div>
            <div className="h-[96px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={consistencyData}
                  margin={{ top: 4, right: 6, left: -26, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6E2DA" vertical={false} />
                  <XAxis
                    dataKey="clusterId"
                    tick={{ fontSize: 9.5, fill: '#5C6460', fontFamily: 'JetBrains Mono' }}
                    axisLine={{ stroke: '#E6E2DA' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 20]}
                    tick={{ fontSize: 10, fill: '#5C6460', fontFamily: 'JetBrains Mono' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(val: unknown) => [`${val} / 20`, 'Consistency']}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E6E2DA',
                      borderRadius: '6px',
                      fontSize: '11px',
                    }}
                  />
                  <Bar
                    dataKey="consistency"
                    radius={[3, 3, 0, 0]}
                    cursor="pointer"
                  >
                    {consistencyData.map((entry) => (
                      <Cell
                        key={entry.clusterId}
                        fill={entry.hasContradiction ? '#B85D43' : '#4A6B5D'}
                        onClick={() => onSelectCluster(entry.clusterId)}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {flaggedClusters.length > 0 ? (
            <button
              type="button"
              onClick={() => onSelectCluster(flaggedClusters[0].id)}
              className="mt-2 w-full text-left rounded border border-[#B85D43]/35 bg-[#F8ECE8] px-2.5 py-1.5 text-[11px] text-[#9A3F29] hover:bg-[#F5E3DD] transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2 font-semibold">
                <span className="inline-flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" strokeWidth={1.75} />
                  {flaggedClusters[0].id} • {flaggedClusters[0].neighborhood}
                </span>
                <span className="font-mono-tech text-[10px]">Inspect diff →</span>
              </div>
              <p className="text-[10.5px] truncate mt-0.5">
                {flaggedClusters[0].contradictions[0]?.summary}
              </p>
            </button>
          ) : (
            <div className="mt-2 rounded border border-[#4A6B5D]/25 bg-[#E8F1EC] px-2.5 py-1.5 text-[11px] text-[#2F5A45] flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
              <span>All active incident clusters report consistent ground conditions.</span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
