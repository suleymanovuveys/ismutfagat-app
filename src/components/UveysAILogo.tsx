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
 * Minimalist UveysAI logo: solid black rounded square containing a bold white "U"
 * whose right arm ends in a crisp 4-pointed sparkle star.
 */
export const UveysAILogo: React.FC<UveysAILogoProps> = ({ size = 'md', className = '' }) => {
  return (
    <div
      aria-label="UveysAI"
      className={`${SIZE_CLASSES[size]} overflow-hidden shrink-0 select-none flex items-center justify-center bg-black ring-1 ring-white/15 ${className}`}
    >
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full block"
        aria-hidden="true"
      >
        <rect width="64" height="64" fill="#000000" />
        {/* Bold white U stroke */}
        <path
          d="M19 25V34.5C19 41.1274 24.3726 46.5 31 46.5C37.6274 46.5 43 41.1274 43 34.5V26"
          stroke="#FFFFFF"
          strokeWidth="7.8"
          strokeLinecap="round"
        />
        {/* Crisp 4-pointed sparkle star crowning the right stem of the U */}
        <path
          d="M43 11.5C43.9 18.4 46.1 20.6 53 21.5C46.1 22.4 43.9 24.6 43 31.5C42.1 24.6 39.9 22.4 33 21.5C39.9 20.6 42.1 18.4 43 11.5Z"
          fill="#FFFFFF"
        />
      </svg>
    </div>
  );
};
