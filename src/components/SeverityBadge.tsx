import React from 'react';
import type { UrgencyLevel } from '../types/flood';

interface SeverityBadgeProps {
  urgency: UrgencyLevel;
  size?: 'xs' | 'sm' | 'md';
}

const SEVERITY_STYLES: Record<UrgencyLevel, { bg: string; text: string; dot: string }> = {
  Critical: {
    bg: 'bg-[#F8ECE8] border-[#B85D43]/35',
    text: 'text-[#9A3F29]',
    dot: 'bg-[#B85D43]',
  },
  High: {
    bg: 'bg-[#FEF5E4] border-[#C18A32]/40',
    text: 'text-[#8F6114]',
    dot: 'bg-[#C18A32]',
  },
  Moderate: {
    bg: 'bg-[#EBF0F4] border-[#5B7A8C]/35',
    text: 'text-[#3B5A6E]',
    dot: 'bg-[#5B7A8C]',
  },
  Low: {
    bg: 'bg-[#E8F1EC] border-[#4A6B5D]/35',
    text: 'text-[#2F5A45]',
    dot: 'bg-[#4A6B5D]',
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
