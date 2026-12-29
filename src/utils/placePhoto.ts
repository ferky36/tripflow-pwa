const PHOTO_CACHE_KEY = 'tripflow_place_photos_v1';
const MAX_CACHE_ENTRIES = 120;

const inflight = new Map<string, Promise<string | null>>();
let memoryCache: Record<string, string | null> | null = null;

function readCache(): Record<string, string | null> {
  if (memoryCache) return memoryCache;
  try {
    const raw = localStorage.getItem(PHOTO_CACHE_KEY);
    memoryCache = raw ? (JSON.parse(raw) as Record<string, string | null>) : {};
  } catch {
    memoryCache = {};
  }
  return memoryCache;
}

function writeCache(key: string, value: string | null) {
  const map = readCache();
  map[key] = value;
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

export function getCachedPlacePhoto(query: string, dest?: string): string | null | undefined {
  const key = `${query.trim().toLowerCase()}|${(dest ?? '').trim().toLowerCase()}`;
  const map = readCache();
  return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : undefined;
}

/**
 * Fetches a representative destination photo via /api/place-photo
 * (Google Maps og:image -> Wikipedia -> Wikimedia Commons) with localStorage caching
 * and inflight request deduplication.
 */
export async function fetchPlacePhotoUrl(
  query: string,
  dest?: string,
  mapsUrl?: string
): Promise<string | null> {
  const cleanQ = query.trim();
  const cleanDest = (dest ?? '').trim();
  if (cleanQ.length < 2 && !mapsUrl) return null;

  const key = `${cleanQ.toLowerCase()}|${cleanDest.toLowerCase()}`;
  const cached = getCachedPlacePhoto(cleanQ, cleanDest);
  if (cached !== undefined) return cached;

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }

  const existing = inflight.get(key);
  if (existing) return existing;

  const reqPromise = (async () => {
    try {
      const params = new URLSearchParams();
      if (cleanQ) params.set('q', cleanQ);
      if (cleanDest) params.set('dest', cleanDest);
      if (mapsUrl) params.set('mapsUrl', mapsUrl);

      const res = await fetch(`/api/place-photo?${params.toString()}`);
      if (!res.ok) return null;
      const data = (await res.json()) as { photoUrl?: string | null };
      const url = typeof data.photoUrl === 'string' && data.photoUrl.startsWith('https://')
        ? data.photoUrl
        : null;
      writeCache(key, url);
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
    const scale = Math.max(img.width, img.height) > maxDim
      ? maxDim / Math.max(img.width, img.height)
      : 1;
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
