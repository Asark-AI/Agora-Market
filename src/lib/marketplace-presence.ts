export const MARKETPLACE_PRESENCE_ACTIVE_MS = 60_000;
export const MARKETPLACE_PRESENCE_POLL_MS = 15_000;
export const MARKETPLACE_PRESENCE_MAX_RESULTS = 1_000;

const trackedPages = new Set([
  'home',
  'products',
  'product',
  'search',
  'cart',
  'checkout',
  'seller',
  'rider',
  'profile',
  'other',
]);

export type LivePresenceRecord = {
  startedAt: number;
  lastSeen: number;
  pageViewedAt: number;
  page: string;
};

export type LivePresenceSession = {
  page: string;
  lastSeen: string;
  pageViewedAt: string;
};

export function getTrackedMarketplacePage(pathname: string) {
  if (!pathname.startsWith('/') || pathname.startsWith('/super') || pathname.startsWith('/admin') || pathname.startsWith('/api')) {
    return null;
  }
  const firstSegment = pathname.split('?')[0].split('/').filter(Boolean)[0] || 'home';
  return trackedPages.has(firstSegment) ? firstSegment : 'other';
}

export function buildLivePresenceSnapshot(
  value: unknown,
  now = Date.now(),
  maxResults = MARKETPLACE_PRESENCE_MAX_RESULTS,
) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { sessions: [] as LivePresenceSession[], truncated: false };
  }

  const entries = Object.values(value as Record<string, unknown>)
    .filter((entry): entry is LivePresenceRecord => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
      const record = entry as Partial<LivePresenceRecord>;
      return Number.isSafeInteger(record.startedAt)
        && Number.isSafeInteger(record.lastSeen)
        && Number.isSafeInteger(record.pageViewedAt)
        && typeof record.page === 'string'
        && trackedPages.has(record.page)
        && (record.lastSeen as number) <= now + 5_000
        && now - (record.lastSeen as number) <= MARKETPLACE_PRESENCE_ACTIVE_MS
        && (record.pageViewedAt as number) <= now + 5_000;
    })
    .sort((left, right) => right.pageViewedAt - left.pageViewedAt);

  const truncated = entries.length > maxResults;
  return {
    sessions: entries.slice(0, maxResults).map((entry) => ({
      page: entry.page,
      lastSeen: new Date(entry.lastSeen).toISOString(),
      pageViewedAt: new Date(entry.pageViewedAt).toISOString(),
    })),
    truncated,
  };
}
