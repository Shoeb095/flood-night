import React from 'react';
import type { UrgencyLevel } from '../types/flood';

interface SeverityBadgeProps {
  urgency: UrgencyLevel;
  size?: 'xs' | 'sm' | 'md';
}

const SEVERITY_STYLES: Record<UrgencyLevel, { bg: string; text: string; dot: string }> = {
  Critical: {
    bg: 'bg-[#F8ECE8] border-[#B85D43]/35 dark:bg-[#2E201C] dark:border-[#D17B62]/45',
    text: 'text-[#9A3F29] dark:text-[#E59B85]',
    dot: 'bg-[#B85D43] dark:bg-[#D17B62]',
  },
  High: {
    bg: 'bg-[#FEF5E4] border-[#C18A32]/40 dark:bg-[#2B2417] dark:border-[#D6A146]/45',
    text: 'text-[#8F6114] dark:text-[#E6B96C]',
    dot: 'bg-[#C18A32] dark:bg-[#D6A146]',
  },
  Moderate: {
    bg: 'bg-[#EBF0F4] border-[#5B7A8C]/35 dark:bg-[#1E2930] dark:border-[#91AFC0]/40',
    text: 'text-[#3B5A6E] dark:text-[#A5C2D2]',
    dot: 'bg-[#5B7A8C] dark:bg-[#91AFC0]',
  },
  Low: {
    bg: 'bg-[#E8F1EC] border-[#4A6B5D]/35 dark:bg-[#1F2D26] dark:border-[#88A995]/40',
    text: 'text-[#2F5A45] dark:text-[#9CC0AA]',
    dot: 'bg-[#4A6B5D] dark:bg-[#88A995]',
  },
};

export const SeverityBadge: React.FC<SeverityBadgeProps> = ({ urgency, size = 'sm' }) => {
  const style = SEVERITY_STYLES[urgency];
  const pad =
    size === 'xs'
      ? 'px-1.5 py-[1px] text-[10px]'
      : size === 'sm'
        ? 'px-2 py-0.5 text-[11px]'
        : 'px-2.5 py-0.5 text-xs';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border font-medium whitespace-nowrap leading-tight ${pad} ${style.bg} ${style.text}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.dot}`} aria-hidden="true" />
      <span>{urgency}</span>
    </span>
  );
};
