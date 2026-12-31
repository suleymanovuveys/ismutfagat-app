import React from 'react';

interface UveysAILogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UveysAILogoProps['size']>, string> = {
  xs: 'w-5 h-5 rounded-md',
  sm: 'w-7 h-7 rounded-lg',
  md: 'w-9 h-9 rounded-xl',
  lg: 'w-16 h-16 rounded-2xl',
};

/**
 * Simple, modern minimalist UveysAI robot emblem.
 * Matches Qaimzəki's clean geometric brand language and stays razor-sharp at every size.
 */
export const UveysAILogo: React.FC<UveysAILogoProps> = ({ size = 'md', className = '' }) => {
  return (
    <div
      aria-label="UveysAI"
      className={`${SIZE_CLASSES[size]} overflow-hidden shrink-0 select-none flex items-center justify-center bg-[#0b0f1a] ring-1 ring-white/12 ${className}`}
    >
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full block"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="uveysCleanBg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1e3a8a" />
            <stop offset="55%" stopColor="#0f172a" />
            <stop offset="100%" stopColor="#090d16" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" fill="url(#uveysCleanBg)" />
        {/* Minimal top antenna dot + stem */}
        <line x1="32" y1="12.5" x2="32" y2="18.5" stroke="#38bdf8" strokeWidth="3.2" strokeLinecap="round" />
        <circle cx="32" cy="10.5" r="3.4" fill="#38bdf8" />
        {/* Clean side headphone/ear nodes */}
        <rect x="9.5" y="28.5" width="4.5" height="12" rx="2.25" fill="#94a3b8" />
        <rect x="50" y="28.5" width="4.5" height="12" rx="2.25" fill="#94a3b8" />
        {/* Sleek white rounded robot head */}
        <rect x="14" y="18.5" width="36" height="31" rx="13" fill="#f8fafc" />
        {/* Minimal dark curved visor */}
        <rect x="19" y="24.5" width="26" height="16.5" rx="8.25" fill="#0b1120" />
        {/* Two clean, friendly glowing cyan pill eyes */}
        <rect x="24.2" y="29.4" width="5.2" height="7" rx="2.6" fill="#38bdf8" />
        <rect x="34.6" y="29.4" width="5.2" height="7" rx="2.6" fill="#38bdf8" />
      </svg>
    </div>
  );
};
