import React from 'react';

interface FloodNightLogoProps {
  size?: number;
  className?: string;
}

/**
 * Distinctive architectural civic-GIS emblem for Flood Night:
 * Topographic contour frame + hydro-datum wave + precision target reticle.
 */
export const FloodNightLogo: React.FC<FloodNightLogoProps> = ({
  size = 30,
  className = '',
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {/* Architectural rounded-square frame */}
      <rect
        x="1"
        y="1"
        width="30"
        height="30"
        rx="6"
        fill="#FFFFFF"
        stroke="#D8D3C8"
        strokeWidth="1.25"
      />
      {/* Subtle sector contour grid */}
      <path
        d="M7 9.5H25M7 22.5H25"
        stroke="#E6E2DA"
        strokeWidth="1"
        strokeLinecap="round"
      />
      {/* Hydro-datum elevated crest & flood wave */}
      <path
        d="M5.5 18.5C7.6 18.5 8.8 14.5 11.2 14.5C13.6 14.5 14.4 19.5 16.8 19.5C19.2 19.5 20.1 15.5 22.5 15.5C24.2 15.5 25.1 17.4 26.5 17.6"
        stroke="#4A6B5D"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Secondary depth datum arc */}
      <path
        d="M6.5 22.8C9.2 21.8 11.5 23.6 14.2 22.8C16.9 22 18.8 23.6 21.5 22.6C23.1 22 24.4 22.4 25.5 22.7"
        stroke="#5B7A8C"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
      {/* Night-watch geospatial reticle & alert beacon */}
      <circle
        cx="16"
        cy="10.2"
        r="3.2"
        fill="#FAF8F4"
        stroke="#1E2321"
        strokeWidth="1.4"
      />
      <circle cx="16" cy="10.2" r="1.35" fill="#B85D43" />
    </svg>
  );
};
