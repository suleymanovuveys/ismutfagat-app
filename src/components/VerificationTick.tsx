import React from 'react';
import { BadgeCheck } from 'lucide-react';

export type VerificationTier = 'grey' | 'blue' | 'gold' | 'red';

export function getVerificationTier(followerCount?: number | null): VerificationTier | null {
  const n = typeof followerCount === 'number' && Number.isFinite(followerCount) ? followerCount : 0;
  if (n >= 1_000_000) return 'red';
  if (n >= 100_000) return 'gold';
  if (n >= 50_000) return 'blue';
  if (n >= 1_000) return 'grey';
  return null;
}

const TIER_META: Record<
  VerificationTier,
  { colorClass: string; label: string; ariaLabel: string }
> = {
  grey: {
    colorClass: 'text-[#94a3b8]',
    label: 'Boz tik (1K+ takipçi)',
    ariaLabel: 'Boz tik',
  },
  blue: {
    colorClass: 'text-[#3b82f6]',
    label: 'Mavi tik (50K+ takipçi)',
    ariaLabel: 'Mavi tik',
  },
  gold: {
    colorClass: 'text-[#f59e0b]',
    label: 'Altın tik (100K+ takipçi)',
    ariaLabel: 'Altın tik',
  },
  red: {
    colorClass: 'text-[#ef4444]',
    label: 'Qırmızı tik (1M+ takipçi)',
    ariaLabel: 'Qırmızı tik',
  },
};

interface VerificationTickProps {
  count?: number | null;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

export const VerificationTick: React.FC<VerificationTickProps> = ({
  count,
  size = 'sm',
  className = '',
}) => {
  const tier = getVerificationTier(count);
  if (!tier) return null;
  const meta = TIER_META[tier];
  const sizeClass =
    size === 'xs' ? 'w-3 h-3' : size === 'md' ? 'w-[18px] h-[18px]' : 'w-3.5 h-3.5';

  return (
    <span
      title={meta.label}
      aria-label={meta.ariaLabel}
      className={`inline-flex items-center justify-center shrink-0 align-middle ${className}`}
    >
      <BadgeCheck
        className={`${sizeClass} ${meta.colorClass}`}
        fill="currentColor"
        stroke="#0a0e17"
        strokeWidth={2}
      />
    </span>
  );
};
