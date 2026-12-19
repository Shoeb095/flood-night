import React from 'react';
import { useTheme } from '../context/ThemeContext';
import type { ReliabilityBreakdown } from '../types/flood';

interface ReliabilityGaugeProps {
  score: number;
  breakdown: ReliabilityBreakdown;
  subtitle?: string;
  compact?: boolean;
}

export const ReliabilityGauge: React.FC<ReliabilityGaugeProps> = ({
  score,
  breakdown,
  subtitle,
  compact = false,
}) => {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const radius = compact ? 30 : 36;
  const stroke = compact ? 5.5 : 6.5;
  const circumference = Math.PI * radius;
  const offset = circumference * (1 - clamped / 100);

  const gaugeColor =
    clamped >= 75
      ? isDark
        ? '#88A995'
        : '#4A6B5D'
      : clamped >= 55
        ? isDark
          ? '#D6A146'
          : '#C18A32'
        : isDark
          ? '#D17B62'
          : '#B85D43';

  const trackStroke = isDark ? '#343D37' : '#E6E2DA';
  const scoreFill = isDark ? '#F0F1EC' : '#1E2321';

  const items = [
    { label: 'Corroboration', value: breakdown.corroboration, max: 35 },
    { label: 'Location & Evidence', value: breakdown.specificity, max: 30 },
    { label: 'Consistency', value: breakdown.consistency, max: 20 },
    { label: 'Recency', value: breakdown.recency, max: 15 },
  ];

  return (
    <div className="flex items-center gap-3.5">
      <div className="shrink-0 flex flex-col items-center">
        <svg
          width={compact ? 76 : 90}
          height={compact ? 46 : 54}
          viewBox={`0 0 ${compact ? 76 : 90} ${compact ? 46 : 54}`}
          aria-label={`Reliability score ${clamped} out of 100`}
        >
          <path
            d={compact ? 'M 8 39 A 30 30 0 0 1 68 39' : 'M 9 46 A 36 36 0 0 1 81 46'}
            fill="none"
            stroke={trackStroke}
            strokeWidth={stroke}
            strokeLinecap="round"
          />
          <path
            d={compact ? 'M 8 39 A 30 30 0 0 1 68 39' : 'M 9 46 A 36 36 0 0 1 81 46'}
            fill="none"
            stroke={gaugeColor}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-all duration-300"
          />
          <text
            x="50%"
            y={compact ? '36' : '42'}
            textAnchor="middle"
            className="font-mono-tech font-semibold"
            fill={scoreFill}
            fontSize={compact ? 14 : 16}
          >
            {clamped}
          </text>
        </svg>
        <span className="text-[10px] text-[#5C6460] dark:text-[#A6B0A9] -mt-0.5 text-center">
          {subtitle || '/ 100'}
        </span>
      </div>

      <div className="flex-1 min-w-0 space-y-1.5">
        {items.map((item) => {
          const pct = Math.min(100, Math.round((item.value / item.max) * 100));
          const isLow = item.label === 'Consistency' && item.value <= 8;
          return (
            <div key={item.label}>
              <div className="flex items-center justify-between text-[11px] mb-0.5">
                <span className="text-[#5C6460] dark:text-[#A6B0A9] truncate">{item.label}</span>
                <span className="font-mono-tech text-[#1E2321] dark:text-[#F0F1EC] font-medium shrink-0 ml-2">
                  {item.value}/{item.max}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-sm bg-[#FAF8F4] dark:bg-[#171B19] border border-[#E6E2DA] dark:border-[#343D37] overflow-hidden">
                <div
                  className="h-full transition-all duration-300"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: isLow
                      ? isDark
                        ? '#D17B62'
                        : '#B85D43'
                      : isDark
                        ? '#88A995'
                        : '#4A6B5D',
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
