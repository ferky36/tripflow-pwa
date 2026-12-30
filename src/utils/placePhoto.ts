import { db } from '../db/database';

const PHOTO_CACHE_KEY = 'tripflow_place_photos_v4';
const MAX_CACHE_ENTRIES = 150;
const POSITIVE_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days
const NEGATIVE_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours (short negative TTL so retries succeed)

const BAD_STORED_PHOTO_PATTERNS = [
  '.svg',
  'locator',
  'location_map',
  'peta_',
  '_peta',
  'lambang',
  'logo_',
  '_logo',
  'coat_of_arms',
  'emblem',
  'flag_of',
  '_in_indonesia',
];

export const PHOTO_DISABLED_SENTINEL = 'none';

export function isPhotoDisabled(url?: string | null): boolean {
  return url === PHOTO_DISABLED_SENTINEL;
}

/**
 * Rejects previously cached non-photo assets (SVG emblems, coats of arms, locator maps).
 */
export function isValidDisplayPhotoUrl(url?: string | null): boolean {
  if (!url || url === PHOTO_DISABLED_SENTINEL) return false;
  if (url.startsWith('data:image/')) return true;
  if (!url.startsWith('https://')) return false;
  const lower = url.toLowerCase();
  if (BAD_STORED_PHOTO_PATTERNS.some((p) => lower.includes(p))) return false;
  if (
    (lower.includes('wikimedia.org') || lower.includes('wikipedia.org')) &&
    !/\.(?:jpe?g|webp)(?:[?#]|$)/i.test(lower)
  ) {
    return false;
  }
  return true;
}

/**
 * Picks the cleanest place name for photo lookup strictly from the `location` field
 * (never from the activity `title`, which often contains verbs like "Check-in ...").
 */
export function pickPhotoQuery(_title?: string, location?: string): string {
  return (location ?? '').trim();
}

interface CacheEntry {
  url: string | null;
  ts: number;
}

const inflight = new Map<string, Promise<string | null>>();
let memoryCache: Record<string, CacheEntry> | null = null;

function readCache(): Record<string, CacheEntry> {
  if (memoryCache) return memoryCache;
  try {
    const raw = localStorage.getItem(PHOTO_CACHE_KEY);
    memoryCache = raw ? (JSON.parse(raw) as Record<string, CacheEntry>) : {};
  } catch {
    memoryCache = {};
  }
  return memoryCache;
}

function writeCache(key: string, url: string | null) {
  const map = readCache();
  map[key] = { url, ts: Date.now() };
  const keys = Object.keys(map);
  if (keys.length > MAX_CACHE_ENTRIES) {
    delete map[keys[0]];
  }
  try {
    localStorage.setItem(PHOTO_CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

function isEntryFresh(entry: CacheEntry): boolean {
  const ttl = entry.url ? POSITIVE_TTL_MS : NEGATIVE_TTL_MS;
  return Date.now() - entry.ts < ttl;
}

function makeCacheKey(query: string, dest?: string, mapsUrl?: string): string {
  const m = (mapsUrl ?? '').trim().slice(0, 120);
  return `${query.trim().toLowerCase()}|${(dest ?? '').trim().toLowerCase()}|${m}`;
}

export function getCachedPlacePhoto(
  query: string,
  dest?: string,
  mapsUrl?: string
): string | null | undefined {
  const key = makeCacheKey(query, dest, mapsUrl);
  const entry = readCache()[key];
  if (!entry || !isEntryFresh(entry)) return undefined;
  return entry.url;
}

/**
 * Fetches a representative destination photo via /api/place-photo
 * with TTL localStorage caching and inflight deduplication.
 * Set `forceRefresh = true` only for explicit user-triggered refresh.
 */
export async function fetchPlacePhotoUrl(
  query: string,
  dest?: string,
  mapsUrl?: string,
  forceRefresh = false
): Promise<string | null> {
  const cleanQ = query.trim();
  const cleanDest = (dest ?? '').trim();
  const cleanMapsUrl = (mapsUrl ?? '').trim();
  if (cleanQ.length < 2 && !cleanMapsUrl) return null;

  const key = makeCacheKey(cleanQ, cleanDest, cleanMapsUrl);
  if (!forceRefresh) {
    const cached = getCachedPlacePhoto(cleanQ, cleanDest, cleanMapsUrl);
    if (cached !== undefined) return cached;
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }

  const existing = inflight.get(key);
  if (existing && !forceRefresh) return existing;

  const reqPromise = (async () => {
    try {
      const params = new URLSearchParams();
      if (cleanQ) params.set('q', cleanQ);
      if (cleanDest) params.set('dest', cleanDest);
      if (cleanMapsUrl) params.set('mapsUrl', cleanMapsUrl);
      if (forceRefresh) params.set('refresh', '1');

      const res = await fetch(`/api/place-photo?${params.toString()}`, {
        cache: forceRefresh ? 'no-store' : 'default',
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { photoUrl?: string | null };
      const url =
        typeof data.photoUrl === 'string' && data.photoUrl.startsWith('https://')
          ? data.photoUrl
          : null;
      if (url || !forceRefresh) {
        writeCache(key, url);
      }
      return url;
    } catch {
      return null;
    } finally {
      inflight.delete(key);
    }
  })();

  inflight.set(key, reqPromise);
  return reqPromise;
}

/**
 * Event-driven background photo backfill: fetches once and persists permanently
 * into Dexie `activities.photoUrl` so future renders make 0 API requests.
 */
export async function resolveAndPersistActivityPhoto(
  activityId: number,
  query: string,
  dest?: string,
  mapsUrl?: string
): Promise<string | null> {
  try {
    const existing = await db.activities.get(activityId);
    if (!existing || isPhotoDisabled(existing.photoUrl)) return null;
  } catch {
    return null;
  }

  const url = await fetchPlacePhotoUrl(query, dest, mapsUrl);
  try {
    const existing = await db.activities.get(activityId);
    if (!existing || isPhotoDisabled(existing.photoUrl)) return null;
    const hasGoodExisting = isValidDisplayPhotoUrl(existing.photoUrl);
    if (!hasGoodExisting) {
      await db.activities.update(activityId, { photoUrl: url ?? undefined });
    }
  } catch {
    // ignore if activity was deleted in the meantime
  }
  return url;
}

/**
 * Compresses a user-selected photo to a compact JPEG data URL (< 60 KB)
 * suitable for offline IndexedDB storage in Dexie.
 */
export async function compressCoverPhotoToDataUrl(file: File): Promise<string> {
  const objUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image load error'));
      el.src = objUrl;
    });
    const maxDim = 640;
    const scale =
      Math.max(img.width, img.height) > maxDim ? maxDim / Math.max(img.width, img.height) : 1;
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unsupported');
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.72);
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}
