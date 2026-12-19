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
import { useTheme } from '../context/ThemeContext';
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
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  const severityConfig: Array<{
    level: UrgencyLevel;
    short: string;
    color: string;
    activeBg: string;
    activeText: string;
  }> = [
    {
      level: 'Critical',
      short: 'CRIT',
      color: isDark ? '#D17B62' : '#B85D43',
      activeBg: 'bg-[#F8ECE8] border-[#B85D43]/40 dark:bg-[#2E201C] dark:border-[#D17B62]/45',
      activeText: 'text-[#9A3F29] dark:text-[#E59B85]',
    },
    {
      level: 'High',
      short: 'HIGH',
      color: isDark ? '#D6A146' : '#C18A32',
      activeBg: 'bg-[#FEF5E4] border-[#C18A32]/40 dark:bg-[#2B2417] dark:border-[#D6A146]/45',
      activeText: 'text-[#8F6114] dark:text-[#E6B96C]',
    },
    {
      level: 'Moderate',
      short: 'MOD',
      color: isDark ? '#91AFC0' : '#5B7A8C',
      activeBg: 'bg-[#EBF0F4] border-[#5B7A8C]/40 dark:bg-[#1E2930] dark:border-[#91AFC0]/45',
      activeText: 'text-[#3B5A6E] dark:text-[#A5C2D2]',
    },
    {
      level: 'Low',
      short: 'LOW',
      color: isDark ? '#88A995' : '#4A6B5D',
      activeBg: 'bg-[#E8F1EC] border-[#4A6B5D]/40 dark:bg-[#1F2D26] dark:border-[#88A995]/45',
      activeText: 'text-[#2F5A45] dark:text-[#9CC0AA]',
    },
  ];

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
      className="bg-[#E6E2DA] dark:bg-[#343D37] border border-[#E6E2DA] dark:border-[#343D37] rounded-md mb-3 overflow-hidden"
    >
      <div className="grid grid-cols-2 md:grid-cols-3 xl:flex xl:flex-nowrap gap-px items-stretch">
        {/* 1. Incident Count & Population Impact */}
        <div className="bg-[#FFFFFF] dark:bg-[#222925] px-2.5 sm:px-3 py-2 flex items-center gap-2 sm:gap-2.5 xl:min-w-[180px] shrink-0 min-w-0">
          <div className="w-6 h-6 sm:w-7 sm:h-7 rounded bg-[#E8F1EC] dark:bg-[#1F2D26] text-[#2F5A45] dark:text-[#88A995] flex items-center justify-center shrink-0">
            <Layers className="w-3.5 h-3.5" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <div className="flex items-baseline gap-1 sm:gap-1.5">
              <span className="font-mono-tech text-[13.5px] sm:text-[14px] font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                {totalClusters}
              </span>
              <span className="text-[10.5px] sm:text-[11px] font-medium text-[#5C6460] dark:text-[#A6B0A9] truncate">
                Incidents
              </span>
            </div>
            <div className="flex items-center gap-1 text-[9.5px] sm:text-[10px] text-[#5C6460] dark:text-[#A6B0A9] truncate">
              <span className="font-mono-tech">{totalReports} rpts</span>
              <span className="text-[#D3CEC3] dark:text-[#343D37]">•</span>
              <span className="inline-flex items-center gap-0.5 font-mono-tech text-[#1E2321] dark:text-[#F0F1EC]">
                <Users
                  className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-[#5B7A8C] dark:text-[#91AFC0]"
                  strokeWidth={1.75}
                />
                {totalPeopleAtRisk} risk
              </span>
            </div>
          </div>
        </div>

        {/* 2. Resource Availability */}
        <button
          type="button"
          onClick={onGoToDispatch}
          className="bg-[#FFFFFF] dark:bg-[#222925] px-2.5 sm:px-3 py-2 flex items-center gap-2 text-left hover:bg-[#FAF8F4] dark:hover:bg-[#28302B] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#4A6B5D] dark:focus-visible:ring-[#88A995] min-w-0 shrink-0 xl:order-4"
        >
          <div className="w-6 h-6 sm:w-7 sm:h-7 rounded bg-[#EBF0F4] dark:bg-[#1E2930] text-[#3B5A6E] dark:text-[#91AFC0] flex items-center justify-center shrink-0">
            <Anchor className="w-3.5 h-3.5" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <div className="flex items-baseline gap-1 sm:gap-1.5">
              <span className="font-mono-tech text-[13px] sm:text-[13.5px] font-semibold text-[#3B5A6E] dark:text-[#91AFC0]">
                {availBoats + availMed}
                <span className="text-[10px] font-normal text-[#5C6460] dark:text-[#A6B0A9]">
                  /{units.length}
                </span>
              </span>
              <span className="text-[10.5px] sm:text-[11px] font-medium text-[#1E2321] dark:text-[#F0F1EC] truncate">
                Ready
              </span>
            </div>
            <p className="text-[9.5px] sm:text-[10px] text-[#5C6460] dark:text-[#A6B0A9] font-mono-tech whitespace-nowrap">
              {availBoats}/{boats.length} Boat • {availMed}/{medTeams.length} Med
            </p>
          </div>
        </button>

        {/* 3. Verification Queue */}
        <button
          type="button"
          onClick={onOpenVerificationQueue}
          className="bg-[#FFFFFF] dark:bg-[#222925] px-2.5 sm:px-3 py-2 flex items-center gap-2 text-left hover:bg-[#FAF8F4] dark:hover:bg-[#28302B] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#4A6B5D] dark:focus-visible:ring-[#88A995] min-w-0 shrink-0 xl:order-3"
        >
          <div className="w-6 h-6 sm:w-7 sm:h-7 rounded bg-[#FEF5E4] dark:bg-[#2B2417] text-[#8F6114] dark:text-[#E6B96C] flex items-center justify-center shrink-0">
            <HelpCircle className="w-3.5 h-3.5" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <div className="flex items-baseline gap-1 sm:gap-1.5">
              <span className="font-mono-tech text-[13px] sm:text-[13.5px] font-semibold text-[#8F6114] dark:text-[#E6B96C]">
                {totalVerificationPending}
              </span>
              <span className="text-[10.5px] sm:text-[11px] font-medium text-[#1E2321] dark:text-[#F0F1EC] truncate">
                Verify Queue
              </span>
            </div>
            <p className="text-[9.5px] sm:text-[10px] text-[#5C6460] dark:text-[#A6B0A9] truncate">
              {unverifiedReports.length} unloc • {verificationClustersCount} unconf
            </p>
          </div>
        </button>

        {/* 4. Contradiction Alerts */}
        <button
          type="button"
          onClick={onFocusContradiction}
          className={`px-2.5 sm:px-3 py-2 flex items-center gap-2 text-left transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#4A6B5D] dark:focus-visible:ring-[#88A995] min-w-0 shrink-0 xl:order-5 ${
            contradictionsCount > 0
              ? 'bg-[#FDF6F4] hover:bg-[#F8ECE8] dark:bg-[#2A1F1C] dark:hover:bg-[#322420]'
              : 'bg-[#FFFFFF] hover:bg-[#FAF8F4] dark:bg-[#222925] dark:hover:bg-[#28302B]'
          }`}
        >
          <div
            className={`w-6 h-6 sm:w-7 sm:h-7 rounded flex items-center justify-center shrink-0 ${
              contradictionsCount > 0
                ? 'bg-[#F8ECE8] text-[#B85D43] dark:bg-[#382520] dark:text-[#D17B62]'
                : 'bg-[#E8F1EC] text-[#2F5A45] dark:bg-[#1F2D26] dark:text-[#88A995]'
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
                  contradictionsCount > 0
                    ? 'text-[#9A3F29] dark:text-[#D17B62]'
                    : 'text-[#2F5A45] dark:text-[#88A995]'
                }`}
              >
                {contradictionsCount}
              </span>
              <span className="text-[10.5px] sm:text-[11px] font-medium text-[#1E2321] dark:text-[#F0F1EC] truncate">
                Conflicts
              </span>
            </div>
            <p className="text-[9.5px] sm:text-[10px] text-[#5C6460] dark:text-[#A6B0A9] truncate">
              {contradictionsCount > 0 ? 'Inspect diff' : 'Consistent'}
            </p>
          </div>
        </button>

        {/* 5. Severity Distribution (Interactive Segmented Strip) */}
        <div className="bg-[#FFFFFF] dark:bg-[#222925] px-2.5 sm:px-3 py-2 col-span-2 md:col-span-2 xl:order-2 xl:flex-1 min-w-0 flex flex-col justify-center gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-[10px] uppercase tracking-wider font-semibold text-[#5C6460] dark:text-[#A6B0A9] whitespace-nowrap">
              Severity
            </span>
            <div className="flex flex-wrap items-center gap-1">
              {severityConfig.map((cfg) => {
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
                        : 'bg-[#FAF8F4] dark:bg-[#171B19] border-[#E6E2DA] dark:border-[#343D37] text-[#5C6460] dark:text-[#A6B0A9] hover:text-[#1E2321] dark:hover:text-[#F0F1EC]'
                    }`}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: cfg.color }}
                    />
                    <span>{cfg.short}</span>
                    <span className="font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className="h-1.5 w-full rounded-sm bg-[#F4F1EA] dark:bg-[#171B19] overflow-hidden flex"
            role="img"
            aria-label="Proportional severity distribution bar"
          >
            {severityConfig.map((cfg) => {
              const count = severityCounts[cfg.level];
              if (count === 0) return null;
              return (
                <div
                  key={cfg.level}
                  style={{
                    width: `${(count / Math.max(1, totalClusters)) * 100}%`,
                    backgroundColor: cfg.color,
                  }}
                  className="h-full border-r border-[#FFFFFF]/70 dark:border-[#171B19]/70 last:border-r-0 transition-all duration-300"
                />
              );
            })}
          </div>
        </div>

        {/* 6. Telemetry / Charts Toggle */}
        <div className="bg-[#FAF8F4] dark:bg-[#1B211E] px-2.5 sm:px-3 py-2 col-span-2 md:col-span-1 xl:order-6 flex items-center justify-between md:justify-end gap-2 shrink-0">
          <span className="md:hidden text-[10.5px] font-medium text-[#5C6460] dark:text-[#A6B0A9]">
            Operational Charts
          </span>
          <button
            type="button"
            onClick={onToggleAnalytics}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              showAnalytics
                ? 'bg-[#4A6B5D] border-[#4A6B5D] text-[#FFFFFF] dark:bg-[#88A995] dark:border-[#88A995] dark:text-[#141916]'
                : 'bg-[#FFFFFF] dark:bg-[#222925] border-[#E6E2DA] dark:border-[#343D37] text-[#1E2321] dark:text-[#F0F1EC] hover:border-[#4A6B5D]/50 dark:hover:border-[#88A995]/50'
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
