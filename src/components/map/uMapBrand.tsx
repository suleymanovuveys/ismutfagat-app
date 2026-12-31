import React from 'react';

interface UMapLogoProps {
  size?: number;
  className?: string;
}

/**
 * Original architectural brand mark for U xəritə.
 * Clean geometric monochrome silver/white spatial compass-U silhouette.
 */
export const UMapLogo: React.FC<UMapLogoProps> = ({ size = 24, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect x="2" y="2" width="28" height="28" rx="8" fill="#0b0d10" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
    <path
      d="M10 9.5V16.8C10 20.1137 12.6863 22.8 16 22.8C19.3137 22.8 22 20.1137 22 16.8V9.5"
      stroke="#f8fafc"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    <path d="M16 7.5L18.2 12H13.8L16 7.5Z" fill="#cbd5e1" />
    <circle cx="16" cy="18" r="1.75" fill="#94a3b8" />
  </svg>
);
