import React, { useId } from 'react';

interface UmailLogoProps {
  size?: number;
  className?: string;
}

/**
 * Original Umail (@umail.com) brand mark:
 * Signature rx=18 squircle matching ismutfagat's silhouette, pairing a bold
 * geometric "U" glyph with a clean folded envelope flap and sky-to-sapphire depth.
 */
export const UmailLogo: React.FC<UmailLogoProps> = ({ size = 32, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  const bgId = `umail-bg-${uid}`;
  const sheenId = `umail-sheen-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 select-none block ${className}`}
      aria-label="Umail"
      role="img"
    >
      <defs>
        <linearGradient id={bgId} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="52%" stopColor="#2563eb" />
          <stop offset="100%" stopColor="#0f172a" />
        </linearGradient>
        <linearGradient id={sheenId} x1="12" y1="6" x2="50" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Outer squircle badge */}
      <rect x="2" y="2" width="60" height="60" rx="18" fill={`url(#${bgId})`} />
      <rect x="2.75" y="2.75" width="58.5" height="58.5" rx="17.25" stroke="white" strokeOpacity="0.18" strokeWidth="1.5" />
      <rect x="4" y="4" width="56" height="28" rx="14" fill={`url(#${sheenId})`} />

      {/* Crisp geometric envelope body */}
      <rect
        x="12"
        y="17"
        width="40"
        height="30"
        rx="8"
        fill="white"
      />

      {/* Bold "U" integrated with the folded mail flap */}
      <path
        d="M19 23.5L19 32.5C19 38.299 23.701 43 29.5 43H34.5C40.299 43 45 38.299 45 32.5V23.5"
        stroke={`url(#${bgId})`}
        strokeWidth="6.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M21 24.5L32 32.2L43 24.5"
        stroke="#0f172a"
        strokeOpacity="0.16"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Subtle bright sky notification dot */}
      <circle cx="49" cy="17" r="5" fill="#0ea5e9" stroke="#0a0e17" strokeWidth="2.4" />
    </svg>
  );
};
