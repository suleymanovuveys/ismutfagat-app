export interface ChannelProfileOverride {
  uid: string;
  name: string;
  handle: string;
  description: string;
  avatarUrl: string;
  bannerUrl: string;
  updatedAtMs: number;
}

const STORAGE_KEY = 'ismutfagat_channel_overrides_v1';

export function loadChannelOverrides(): Record<string, ChannelProfileOverride> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Record<string, ChannelProfileOverride>;
  } catch {
    return {};
  }
}

export function saveChannelOverride(
  entry: ChannelProfileOverride
): Record<string, ChannelProfileOverride> {
  const current = loadChannelOverrides();
  const next: Record<string, ChannelProfileOverride> = {
    ...current,
    [entry.uid]: entry,
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Quota fallback: keep text + avatarUrl, drop oversized inline banner if needed
    try {
      const compact: Record<string, ChannelProfileOverride> = {
        ...current,
        [entry.uid]: {
          ...entry,
          bannerUrl: entry.bannerUrl.length > 150_000 ? '' : entry.bannerUrl,
        },
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
      return compact;
    } catch {
      // ignore storage errors when browser storage is completely full
    }
  }
  return next;
}
