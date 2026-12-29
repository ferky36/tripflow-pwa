export interface PlaceCandidate {
  name: string;
  address: string;
  lat: number;
  lng: number;
  mapsUrl: string;
  source: 'google_maps' | 'osm';
}

export interface PlaceSearchResult {
  places: PlaceCandidate[];
  provider: 'google_maps' | 'osm' | 'none';
  offline?: boolean;
  error?: boolean;
}

const memoryCache = new Map<string, PlaceSearchResult>();

/**
 * Searches real places and coordinates via TripFlow's multi-tier /api/find-place endpoint
 * (Tier 1: Gemini + Google Maps Grounding -> Tier 2: OpenStreetMap Nominatim).
 * Returns gracefully when offline so manual Google Maps link paste always works as fallback.
 */
export async function searchPlacesOnline(
  query: string,
  destination?: string
): Promise<PlaceSearchResult> {
  const cleanQuery = query.trim();
  const cleanDest = (destination ?? '').trim();

  if (cleanQuery.length < 2) {
    return { places: [], provider: 'none' };
  }

  const cacheKey = `${cleanQuery.toLowerCase()}|${cleanDest.toLowerCase()}`;
  const cached = memoryCache.get(cacheKey);
  if (cached) return cached;

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { places: [], provider: 'none', offline: true };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 10000);

  try {
    const params = new URLSearchParams({ q: cleanQuery });
    if (cleanDest) params.set('dest', cleanDest);

    const res = await fetch(`/api/find-place?${params.toString()}`, {
      signal: controller.signal,
    });

    if (!res.ok) {
      return { places: [], provider: 'none', error: true };
    }

    const data = (await res.json()) as {
      places?: PlaceCandidate[];
      provider?: 'google_maps' | 'osm' | 'none';
    };

    const result: PlaceSearchResult = {
      places: Array.isArray(data.places) ? data.places : [],
      provider: data.provider ?? 'none',
    };

    if (result.places.length > 0) {
      memoryCache.set(cacheKey, result);
    }

    return result;
  } catch {
    return { places: [], provider: 'none', error: true };
  } finally {
    window.clearTimeout(timer);
  }
}
