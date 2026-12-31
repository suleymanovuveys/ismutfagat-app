import React from 'react';

interface SceneProps {
  variant: 'sunset' | 'nightcity' | 'moonridge' | 'aurora';
  className?: string;
}

export const SceneArtwork: React.FC<SceneProps> = ({ variant, className = 'w-full h-full' }) => {
  if (variant === 'sunset') {
    return (
      <svg viewBox="0 0 400 225" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
        <defs>
          <linearGradient id="sunSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1b2a4a" />
            <stop offset="45%" stopColor="#7c4a55" />
            <stop offset="80%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#fde68a" />
          </linearGradient>
        </defs>
        <rect width="400" height="225" fill="url(#sunSky)" />
        <circle cx="235" cy="118" r="34" fill="#fef3c7" opacity="0.92" />
        <path d="M0 175 L82 98 L160 158 L255 112 L348 160 L400 132 L400 225 L0 225 Z" fill="#1e293b" />
        <path d="M0 198 L120 142 L220 185 L322 145 L400 178 L400 225 L0 225 Z" fill="#0f172a" />
      </svg>
    );
  }

  if (variant === 'nightcity') {
    return (
      <svg viewBox="0 0 400 225" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
        <defs>
          <linearGradient id="citySky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#082032" />
            <stop offset="100%" stopColor="#0e7490" />
          </linearGradient>
        </defs>
        <rect width="400" height="225" fill="url(#citySky)" />
        <circle cx="290" cy="48" r="18" fill="#e0f2fe" />
        <rect x="28" y="92" width="44" height="133" fill="#0f2942" />
        <rect x="82" y="64" width="52" height="161" fill="#0b1f33" />
        <rect x="148" y="108" width="46" height="117" fill="#0f2942" />
        <rect x="206" y="74" width="54" height="151" fill="#091a2b" />
        <rect x="274" y="114" width="42" height="111" fill="#0f2942" />
        <rect x="328" y="84" width="48" height="141" fill="#0b1f33" />
        <g fill="#7dd3fc" opacity="0.8">
          <rect x="96" y="82" width="6" height="8" /><rect x="112" y="82" width="6" height="8" />
          <rect x="96" y="102" width="6" height="8" /><rect x="112" y="122" width="6" height="8" />
          <rect x="218" y="94" width="7" height="9" /><rect x="236" y="94" width="7" height="9" />
          <rect x="218" y="118" width="7" height="9" /><rect x="236" y="140" width="7" height="9" />
          <rect x="40" y="110" width="6" height="8" /><rect x="54" y="130" width="6" height="8" />
          <rect x="340" y="106" width="6" height="8" /><rect x="356" y="128" width="6" height="8" />
        </g>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 400 225" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="moonSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0f172a" />
          <stop offset="100%" stopColor="#1e3a5f" />
        </linearGradient>
      </defs>
      <rect width="400" height="225" fill="url(#moonSky)" />
      <circle cx="110" cy="54" r="24" fill="#e2e8f0" opacity="0.95" />
      <circle cx="122" cy="48" r="20" fill="#122138" />
      <path d="M0 165 Q100 120 200 160 T400 148 L400 225 L0 225 Z" fill="#0d2238" />
      <path d="M0 192 Q120 158 260 188 T400 176 L400 225 L0 225 Z" fill="#07111e" />
    </svg>
  );
};
