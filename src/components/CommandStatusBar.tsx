import React from 'react';
import {
  AlertTriangle,
  Anchor,
  BarChart3,
  CheckCircle2,
  HelpCircle,
  Layers,
  Users,
} from 'lucide-react';
import { useFlood } from '../context/FloodContext';
import type { UrgencyLevel } from '../types/flood';

interface CommandStatusBarProps {
  activeUrgencyFilter: UrgencyLevel | 'ALL';
  onSelectUrgencyFilter: (level: UrgencyLevel | 'ALL') => void;
  onOpenVerificationQueue: () => void;
  onFocusContradiction: () => void;
  onGoToDispatch: () => void;
  showAnalytics: boolean;
  onToggleAnalytics: () => void;
}

const SEVERITY_CONFIG: Array<{
  level: UrgencyLevel;
  short: string;
  color: string;
  activeBg: string;
  activeText: string;
}> = [
  {
    level: 'Critical',
    short: 'CRIT',
    color: '#B85D43',
    activeBg: 'bg-[#F8ECE8] border-[#B85D43]/40',
    activeText: 'text-[#9A3F29]',
  },
  {
    level: 'High',
    short: 'HIGH',
    color: '#C18A32',
    activeBg: 'bg-[#FEF5E4] border-[#C18A32]/40',
    activeText: 'text-[#8F6114]',
  },
  {
    level: 'Moderate',
    short: 'MOD',
    color: '#5B7A8C',
    activeBg: 'bg-[#EBF0F4] border-[#5B7A8C]/40',
    activeText: 'text-[#3B5A6E]',
  },
  {
    level: 'Low',
    short: 'LOW',
    color: '#4A6B5D',
    activeBg: 'bg-[#E8F1EC] border-[#4A6B5D]/40',
    activeText: 'text-[#2F5A45]',
  },
];

export const CommandStatusBar: React.FC<CommandStatusBarProps> = ({
  activeUrgencyFilter,
  onSelectUrgencyFilter,
  onOpenVerificationQueue,
  onFocusContradiction,
  onGoToDispatch,
  showAnalytics,
  onToggleAnalytics,
}) => {
  const { clusters, unverifiedReports, units } = useFlood();

  const totalClusters = clusters.length;
  const totalReports =
    clusters.reduce((sum, c) => sum + c.reports.length, 0) + unverifiedReports.length;
  const totalPeopleAtRisk = clusters.reduce((sum, c) => sum + c.peopleAtRisk, 0);

  const severityCounts: Record<UrgencyLevel, number> = {
    Critical: 0,
    High: 0,
    Moderate: 0,
    Low: 0,
  };
  clusters.forEach((c) => {
    severityCounts[c.urgency] = (severityCounts[c.urgency] ?? 0) + 1;
  });

  const verificationClustersCount = clusters.filter(
    (c) => c.status === 'Needs Verification'
  ).length;
  const totalVerificationPending = unverifiedReports.length + verificationClustersCount;

  const boats = units.filter((u) => u.type === 'Inflatable Boat');
  const medTeams = units.filter((u) => u.type === 'Medical / Evac Team');
  const availBoats = boats.filter((u) => u.status === 'Available').length;
  const availMed = medTeams.filter((u) => u.status === 'Available').length;

  const contradictionsCount = clusters.filter(
    (c) => c.contradictions.length > 0 || c.status === 'Contradiction Flagged'
  ).length;

  return (
    <section
      aria-label="Live Command Telemetry"
      className="bg-[#E6E2DA] border border-[#E6E2DA] rounded-md mb-3 overflow-hidden"
    >
      <div className="grid grid-cols-2 md:grid-cols-3 xl:flex xl:flex-nowrap gap-px items-stretch">
        {/* 1. Incident Count & Population Impact */}
        <div className="bg-[#FFFFFF] px-2.5 sm:px-3 py-2 flex items-center gap-2 sm:gap-2.5 xl:min-w-[180px] shrink-0 min-w-0">
          <div className="w-6 h-6 sm:w-7 sm:h-7 rounded bg-[#E8F1EC] text-[#2F5A45] flex items-center justify-center shrink-0">
            <Layers className="w-3.5 h-3.5" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <div className="flex items-baseline gap-1 sm:gap-1.5">
              <span className="font-mono-tech text-[13.5px] sm:text-[14px] font-semibold text-[#1E2321]">
                {totalClusters}
              </span>
              <span className="text-[10.5px] sm:text-[11px] font-medium text-[#5C6460] truncate">
                Incidents
              </span>
            </div>
            <div className="flex items-center gap-1 text-[9.5px] sm:text-[10px] text-[#5C6460] truncate">
              <span className="font-mono-tech">{totalReports} rpts</span>
              <span className="text-[#D3CEC3]">•</span>
              <span className="inline-flex items-center gap-0.5 font-mono-tech text-[#1E2321]">
                <Users className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-[#5B7A8C]" strokeWidth={1.75} />
                {totalPeopleAtRisk} risk
              </span>
            </div>
          </div>
        </div>

        {/* 2. Resource Availability (ordered 2nd on mobile 2x2 grid for quick scan) */}
        <button
          type="button"
          onClick={onGoToDispatch}
          className="bg-[#FFFFFF] px-2.5 sm:px-3 py-2 flex items-center gap-2 text-left hover:bg-[#FAF8F4] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#4A6B5D] min-w-0 shrink-0 xl:order-4"
        >
          <div className="w-6 h-6 sm:w-7 sm:h-7 rounded bg-[#EBF0F4] text-[#3B5A6E] flex items-center justify-center shrink-0">
            <Anchor className="w-3.5 h-3.5" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <div className="flex items-baseline gap-1 sm:gap-1.5">
              <span className="font-mono-tech text-[13px] sm:text-[13.5px] font-semibold text-[#3B5A6E]">
                {availBoats + availMed}
                <span className="text-[10px] font-normal text-[#5C6460]">/{units.length}</span>
              </span>
              <span className="text-[10.5px] sm:text-[11px] font-medium text-[#1E2321] truncate">
                Ready
              </span>
            </div>
            <p className="text-[9.5px] sm:text-[10px] text-[#5C6460] font-mono-tech whitespace-nowrap">
              {availBoats}/{boats.length} Boat • {availMed}/{medTeams.length} Med
            </p>
          </div>
        </button>

        {/* 3. Verification Queue */}
        <button
          type="button"
          onClick={onOpenVerificationQueue}
          className="bg-[#FFFFFF] px-2.5 sm:px-3 py-2 flex items-center gap-2 text-left hover:bg-[#FAF8F4] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#4A6B5D] min-w-0 shrink-0 xl:order-3"
        >
          <div className="w-6 h-6 sm:w-7 sm:h-7 rounded bg-[#FEF5E4] text-[#8F6114] flex items-center justify-center shrink-0">
            <HelpCircle className="w-3.5 h-3.5" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <div className="flex items-baseline gap-1 sm:gap-1.5">
              <span className="font-mono-tech text-[13px] sm:text-[13.5px] font-semibold text-[#8F6114]">
                {totalVerificationPending}
              </span>
              <span className="text-[10.5px] sm:text-[11px] font-medium text-[#1E2321] truncate">
                Verify Queue
              </span>
            </div>
            <p className="text-[9.5px] sm:text-[10px] text-[#5C6460] truncate">
              {unverifiedReports.length} unloc • {verificationClustersCount} unconf
            </p>
          </div>
        </button>

        {/* 4. Contradiction Alerts */}
        <button
          type="button"
          onClick={onFocusContradiction}
          className={`px-2.5 sm:px-3 py-2 flex items-center gap-2 text-left transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#4A6B5D] min-w-0 shrink-0 xl:order-5 ${
            contradictionsCount > 0
              ? 'bg-[#FDF6F4] hover:bg-[#F8ECE8]'
              : 'bg-[#FFFFFF] hover:bg-[#FAF8F4]'
          }`}
        >
          <div
            className={`w-6 h-6 sm:w-7 sm:h-7 rounded flex items-center justify-center shrink-0 ${
              contradictionsCount > 0
                ? 'bg-[#F8ECE8] text-[#B85D43]'
                : 'bg-[#E8F1EC] text-[#2F5A45]'
            }`}
          >
            {contradictionsCount > 0 ? (
              <AlertTriangle className="w-3.5 h-3.5" strokeWidth={1.75} />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-baseline gap-1 sm:gap-1.5">
              <span
                className={`font-mono-tech text-[13px] sm:text-[13.5px] font-semibold ${
                  contradictionsCount > 0 ? 'text-[#9A3F29]' : 'text-[#2F5A45]'
                }`}
              >
                {contradictionsCount}
              </span>
              <span className="text-[10.5px] sm:text-[11px] font-medium text-[#1E2321] truncate">
                Conflicts
              </span>
            </div>
            <p className="text-[9.5px] sm:text-[10px] text-[#5C6460] truncate">
              {contradictionsCount > 0 ? 'Inspect diff' : 'Consistent'}
            </p>
          </div>
        </button>

        {/* 5. Severity Distribution (Interactive Segmented Strip) */}
        <div className="bg-[#FFFFFF] px-2.5 sm:px-3 py-2 col-span-2 md:col-span-2 xl:order-2 xl:flex-1 min-w-0 flex flex-col justify-center gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-[10px] uppercase tracking-wider font-semibold text-[#5C6460] whitespace-nowrap">
              Severity
            </span>
            <div className="flex flex-wrap items-center gap-1">
              {SEVERITY_CONFIG.map((cfg) => {
                const count = severityCounts[cfg.level];
                const isActive = activeUrgencyFilter === cfg.level;
                return (
                  <button
                    key={cfg.level}
                    type="button"
                    onClick={() =>
                      onSelectUrgencyFilter(isActive ? 'ALL' : cfg.level)
                    }
                    title={`Filter queue by ${cfg.level} urgency`}
                    className={`inline-flex items-center gap-1 px-1.5 py-[1px] rounded border text-[9.5px] font-mono-tech transition-colors cursor-pointer whitespace-nowrap ${
                      isActive
                        ? `${cfg.activeBg} ${cfg.activeText} font-semibold`
                        : 'bg-[#FAF8F4] border-[#E6E2DA] text-[#5C6460] hover:text-[#1E2321]'
                    }`}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: cfg.color }}
                    />
                    <span>{cfg.short}</span>
                    <span className="font-semibold text-[#1E2321]">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className="h-1.5 w-full rounded-sm bg-[#F4F1EA] overflow-hidden flex"
            role="img"
            aria-label="Proportional severity distribution bar"
          >
            {SEVERITY_CONFIG.map((cfg) => {
              const count = severityCounts[cfg.level];
              if (count === 0) return null;
              return (
                <div
                  key={cfg.level}
                  style={{
                    width: `${(count / Math.max(1, totalClusters)) * 100}%`,
                    backgroundColor: cfg.color,
                  }}
                  className="h-full border-r border-[#FFFFFF]/70 last:border-r-0 transition-all duration-300"
                />
              );
            })}
          </div>
        </div>

        {/* 6. Telemetry / Charts Toggle */}
        <div className="bg-[#FAF8F4]/90 px-2.5 sm:px-3 py-2 col-span-2 md:col-span-1 xl:order-6 flex items-center justify-between md:justify-end gap-2 shrink-0">
          <span className="md:hidden text-[10.5px] font-medium text-[#5C6460]">
            Operational Charts
          </span>
          <button
            type="button"
            onClick={onToggleAnalytics}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              showAnalytics
                ? 'bg-[#4A6B5D] border-[#4A6B5D] text-[#FFFFFF]'
                : 'bg-[#FFFFFF] border-[#E6E2DA] text-[#1E2321] hover:border-[#4A6B5D]/50'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" strokeWidth={1.65} />
            <span>{showAnalytics ? 'Telemetry Open' : 'Show Telemetry'}</span>
          </button>
        </div>
      </div>
    </section>
  );
};
