import React from 'react';
import type { ClusterStatus } from '../types/flood';

interface StatusBadgeProps {
  status: ClusterStatus;
  size?: 'xs' | 'sm' | 'md';
}

const STATUS_STYLES: Record<ClusterStatus, string> = {
  'High Reliability':
    'bg-[#E8F1EC] text-[#2F5A45] border-[#4A6B5D]/25 dark:bg-[#1F2D26] dark:text-[#9CC0AA] dark:border-[#88A995]/35',
  'Needs Verification':
    'bg-[#FEF5E4] text-[#8F6114] border-[#C18A32]/30 dark:bg-[#2B2417] dark:text-[#E6B96C] dark:border-[#D6A146]/40',
  'Contradiction Flagged':
    'bg-[#F8ECE8] text-[#9A3F29] border-[#B85D43]/30 dark:bg-[#2E201C] dark:text-[#E59B85] dark:border-[#D17B62]/40',
  'Approved / Dispatched':
    'bg-[#EBF0F4] text-[#3B5A6E] border-[#5B7A8C]/30 dark:bg-[#1E2930] dark:text-[#A5C2D2] dark:border-[#91AFC0]/35',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, size = 'sm' }) => {
  const padding =
    size === 'xs'
      ? 'px-1.5 py-[1px] text-[10px]'
      : size === 'sm'
        ? 'px-2 py-0.5 text-[11px]'
        : 'px-2.5 py-0.5 text-xs';
  return (
    <span
      className={`inline-flex items-center rounded border font-medium tracking-tight whitespace-nowrap leading-tight ${padding} ${STATUS_STYLES[status]}`}
    >
      {status}
    </span>
  );
};
