import React from 'react';

interface QaimzekiLogoProps {
  size?: number;
  withWordmark?: boolean;
  wordmarkClassName?: string;
}

export const QaimzekiLogo: React.FC<QaimzekiLogoProps> = ({
  size = 32,
  withWordmark = false,
  wordmarkClassName = 'text-[18px]',
}) => {
  const icon = (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0 select-none block"
      aria-label="ismutfagat"
      role="img"
    >
      {/* Adaptive rounded squircle: white in dark mode, black in light mode */}
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="18"
        className="fill-[#0b0b0c] dark:fill-white transition-colors"
      />
      {/* Two vertical speed/frame bars + bold rounded play triangle */}
      <rect
        x="12.2"
        y="22.8"
        width="4.2"
        height="18.4"
        rx="2.1"
        className="fill-white dark:fill-[#09090b] transition-colors"
      />
      <rect
        x="19.2"
        y="18"
        width="4.8"
        height="28"
        rx="2.4"
        className="fill-white dark:fill-[#09090b] transition-colors"
      />
      <path
        d="M30.6 19.9L48.6 32L30.6 44.1Z"
        strokeWidth="5.4"
        strokeLinejoin="round"
        className="fill-white stroke-white dark:fill-[#09090b] dark:stroke-[#09090b] transition-colors"
      />
    </svg>
  );

  if (!withWordmark) return icon;

  return (
    <span className="inline-flex items-center gap-2.5 shrink-0">
      {icon}
      <span
        className={`font-display font-extrabold tracking-[-0.03em] text-[#0f172a] dark:text-[#f5f7fb] whitespace-nowrap leading-none ${wordmarkClassName}`}
      >
        ismutfagat
      </span>
    </span>
  );
};
