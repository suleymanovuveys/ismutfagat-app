import React, { useState } from 'react';

interface AvatarProps {
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  hasStory?: boolean;
  storySeen?: boolean;
  gradientClass?: string;
  className?: string;
}

const SIZE_MAP = {
  xs: 'w-7 h-7 text-[11px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-16 h-16 text-lg',
  xl: 'w-20 h-20 text-2xl',
};

const PALETTES = [
  'bg-gradient-to-br from-[#22d3ee] to-[#2563eb]',
  'bg-gradient-to-br from-[#3b82f6] to-[#1d4ed8]',
  'bg-gradient-to-br from-[#10b981] to-[#059669]',
  'bg-gradient-to-br from-[#f59e0b] to-[#d97706]',
  'bg-gradient-to-br from-[#06b6d4] to-[#0284c7]',
];

function pickColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash + name.charCodeAt(i)) % PALETTES.length;
  }
  return PALETTES[hash];
}

export const Avatar: React.FC<AvatarProps> = ({
  src,
  name,
  size = 'sm',
  hasStory = false,
  storySeen = false,
  gradientClass,
  className = '',
}) => {
  const [failed, setFailed] = useState(false);
  const initial = (name || 'U').trim().charAt(0).toUpperCase() || 'U';
  const bg = gradientClass || pickColor(name || 'U');

  const ringClass = hasStory
    ? storySeen
      ? 'ring-2 ring-white/25 ring-offset-2 ring-offset-[#0a0e17]'
      : 'ring-2 ring-[#22b8ff] ring-offset-2 ring-offset-[#0a0e17]'
    : '';

  return (
    <div
      className={`${SIZE_MAP[size]} rounded-full overflow-hidden shrink-0 ${bg} flex items-center justify-center font-bold text-white select-none ${ringClass} ${className}`}
    >
      {src && !failed ? (
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span>{initial}</span>
      )}
    </div>
  );
};
