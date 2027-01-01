import React, { useEffect, useState } from 'react';

export const DEFAULT_AVATAR_URL =
  '/assets/aistudio/contact-icon-illustration-isolated_23-2151903357_8273807c.jpg';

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

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const showCustom = Boolean(src && src.trim() && !failed);
  const bg = showCustom ? gradientClass || 'bg-[#131823]' : 'bg-white';

  const ringClass = hasStory
    ? storySeen
      ? 'ring-2 ring-white/25 ring-offset-2 ring-offset-[#0a0e17]'
      : 'ring-2 ring-[#22b8ff] ring-offset-2 ring-offset-[#0a0e17]'
    : '';

  return (
    <div
      className={`${SIZE_MAP[size]} rounded-full overflow-hidden shrink-0 ${bg} flex items-center justify-center font-bold text-white select-none ${ringClass} ${className}`}
    >
      {showCustom ? (
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <img
          src={DEFAULT_AVATAR_URL}
          alt={name || 'Profil'}
          className="w-full h-full object-cover scale-[1.24]"
        />
      )}
    </div>
  );
};
