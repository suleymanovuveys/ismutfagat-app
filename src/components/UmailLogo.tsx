import React from 'react';

interface UmailLogoProps {
  size?: number;
  className?: string;
}

/**
 * Minimalist Umail (@umail.com) logo: solid black rounded square containing
 * a bold white U-shaped mail mark with a rounded V envelope flap.
 */
export const UmailLogo: React.FC<UmailLogoProps> = ({ size = 32, className = '' }) => {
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
      {/* Solid black rounded-square badge with subtle border for dark UI contrast */}
      <rect x="1" y="1" width="62" height="62" rx="16" fill="#000000" />
      <rect
        x="1.625"
        y="1.625"
        width="60.75"
        height="60.75"
        rx="15.375"
        stroke="white"
        strokeOpacity="0.16"
        strokeWidth="1.25"
      />

      {/* Bold white rounded U envelope emblem */}
      <path
        d="M17 20.5L32 32L47 20.5V31.5C47 40.3366 40.2843 47.5 32 47.5C23.7157 47.5 17 40.3366 17 31.5V20.5Z"
        stroke="#FFFFFF"
        strokeWidth="7.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};
