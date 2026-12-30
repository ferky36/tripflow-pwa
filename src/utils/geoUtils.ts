export interface RouteStopLike {
  title: string;
  location: string;
  lat?: number;
  lng?: number;
}

function formatStopForMaps(stop: RouteStopLike): string {
  if (typeof stop.lat === 'number' && typeof stop.lng === 'number') {
    return `${stop.lat},${stop.lng}`;
  }
  const loc = stop.location.trim();
  const title = stop.title.trim();
  if (loc && title && !loc.toLowerCase().includes(title.toLowerCase())) {
    return `${title}, ${loc}`;
  }
  return loc || title;
}

/**
 * Builds a multi-stop Google Maps Directions URL for 2+ activities.
 */
export function buildGoogleMapsDirectionsUrl(stops: RouteStopLike[]): string | null {
  if (stops.length < 2) return null;
  const formatted = stops.map(formatStopForMaps).filter(Boolean);
  if (formatted.length < 2) return null;

  const origin = formatted[0];
  const destination = formatted[formatted.length - 1];
  const waypoints = formatted.slice(1, -1).slice(0, 8);

  const params = new URLSearchParams({
    api: '1',
    origin,
    destination,
    travelmode: 'driving',
  });
  if (waypoints.length > 0) {
    params.set('waypoints', waypoints.join('|'));
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export interface PlaceSearchResult {
  displayName: string;
  shortName: string;
  lat: number;
  lng: number;
}

const CITY_CENTERS: Record<string, [number, number]> = {
  bali: [-8.65, 115.2167],
  tokyo: [35.6762, 139.6503],
  kyoto: [35.0116, 135.7681],
  yogyakarta: [-7.7956, 110.3695],
  jogja: [-7.7956, 110.3695],
  bandung: [-6.9175, 107.6191],
  garut: [-7.2279, 107.9087],
  singapura: [1.3521, 103.8198],
  singapore: [1.3521, 103.8198],
  seoul: [37.5665, 126.978],
  bangkok: [13.7563, 100.5018],
  lombok: [-8.5833, 116.1167],
  jakarta: [-6.2088, 106.8456],
};

export function getCityCenterCoords(destination: string): [number, number] {
  const key = destination.trim().toLowerCase();
  const matched = Object.entries(CITY_CENTERS).find(([city]) => key.includes(city));
  return matched ? matched[1] : [-8.65, 115.2167];
}

function isValidLatLng(lat: number, lng: number): boolean {
  return (
    !Number.isNaN(lat) &&
    !Number.isNaN(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

function isDefaultUsPlaceholder(lat: number, lng: number): boolean {
  return Math.abs(lat - 37.0625) < 0.001 && Math.abs(lng - -95.677068) < 0.001;
}

export interface ResolvedMapsLink {
  lat: number;
  lng: number;
  placeName?: string;
  resolvedUrl?: string;
}

/**
 * Calls the same-origin /api/resolve-maps endpoint (Vite dev middleware locally,
 * Cloudflare Pages Function in production) to unwrap Google Maps short links
 * and place links without inline coordinates. Falls back to OSM geocoding if
 * the server resolves a placeName without coordinates.
 */
export async function resolveGoogleMapsShortUrl(
  shortUrl: string,
  nearCity?: string
): Promise<ResolvedMapsLink | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch(
      `/api/resolve-maps?url=${encodeURIComponent(shortUrl)}`,
      { signal: controller.signal }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      lat?: number | null;
      lng?: number | null;
      placeName?: string;
      resolvedUrl?: string;
    };
    if (
      typeof data.lat === 'number' &&
      typeof data.lng === 'number' &&
      isValidLatLng(data.lat, data.lng) &&
      !isDefaultUsPlaceholder(data.lat, data.lng)
    ) {
      return {
        lat: data.lat,
        lng: data.lng,
        placeName: data.placeName,
        resolvedUrl: data.resolvedUrl,
      };
    }

    // Fallback: if Google returned a place name (from redirected URL) without coords, geocode it
    if (data.placeName) {
      try {
        // If Google Maps already returned a full address (contains comma), geocode without
        // forcing the trip destination bias so departure points (e.g. Depok on a Garut trip) stay accurate.
        const useBias = data.placeName.includes(',') ? undefined : nearCity;
        const candidates = await searchPlacesOnline(data.placeName, useBias);
        if (candidates[0]) {
          return {
            lat: candidates[0].lat,
            lng: candidates[0].lng,
            placeName: data.placeName,
            resolvedUrl: data.resolvedUrl,
          };
        }
      } catch {
        // ignore fallback error
      }
    }

    return null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeout);
  }
}

export interface ParsedMapsInput {
  mapsUrl?: string;
  coords?: { lat: number; lng: number };
  placeName?: string;
  isShortLink?: boolean;
  needsServerResolve?: boolean;
}

/**
 * Parses any pasted Google Maps link (desktop full URL or mobile maps.app.goo.gl short link)
 * or plain coordinates. Extracts clean placeName, mapsUrl, and lat/lng when available.
 */
export function parseGoogleMapsInput(input: string): ParsedMapsInput | null {
  const text = input.trim();
  if (!text) return null;

  const urlMatch = text.match(
    /https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|(?:www\.)?google\.[a-z.]+\/maps|maps\.google\.[a-z.]+)\S*/i
  );
  const coords = parseCoordsFromText(text) ?? undefined;

  if (!urlMatch && !coords) return null;

  const mapsUrl = urlMatch ? urlMatch[0] : undefined;
  const isShortLink = Boolean(
    mapsUrl && /https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(mapsUrl)
  );
  const needsServerResolve = Boolean(mapsUrl && !coords);

  let placeName: string | undefined;
  if (mapsUrl) {
    // 1. Check if text before URL has place name (common when sharing from Google Maps mobile)
    const beforeUrl = text.slice(0, urlMatch?.index ?? 0).trim().replace(/[-–—:•]+$/, '').trim();
    if (beforeUrl) {
      placeName = beforeUrl;
    } else {
      // 2. Extract from /maps/place/Place+Name/
      const placeMatch = mapsUrl.match(/\/maps\/place\/([^/@?]+)/i);
      if (placeMatch?.[1]) {
        try {
          placeName = decodeURIComponent(placeMatch[1].replace(/\+/g, ' ')).trim();
        } catch {
          placeName = placeMatch[1].replace(/\+/g, ' ').trim();
        }
      }
    }
  }

  return { mapsUrl, coords, placeName, isShortLink, needsServerResolve };
}

/**
 * Extracts coordinates from Google Maps URLs (@lat,lng, ?q=lat,lng, !3dlat!4dlng)
 * or plain "lat, lng" text.
 */
export function parseCoordsFromText(input: string): { lat: number; lng: number } | null {
  const text = input.trim();
  if (!text) return null;

  // Priority 1: Exact place pin (!3d<lat>!4d<lng>) over viewport camera (@lat,lng)
  const exactPinMatches = [...text.matchAll(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/g)];
  for (let i = exactPinMatches.length - 1; i >= 0; i--) {
    const m = exactPinMatches[i];
    const lat = Number(m[1]);
    const lng = Number(m[2]);
    if (isValidLatLng(lat, lng)) {
      return { lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) };
    }
  }

  const patterns = [
    /[?&](?:q|query|ll)=(-?\d+\.\d+),(-?\d+\.\d+)/,
    /^(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)$/,
    /@(-?\d+\.\d+),(-?\d+\.\d+)/,
  ];

  for (const regex of patterns) {
    const match = text.match(regex);
    if (match) {
      const lat = Number(match[1]);
      const lng = Number(match[2]);
      if (isValidLatLng(lat, lng)) {
        return { lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) };
      }
    }
  }
  return null;
}

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    name?: string;
    street?: string;
    city?: string;
    county?: string;
    state?: string;
    country?: string;
  };
}

async function searchViaPhoton(
  query: string,
  biasCoords?: [number, number]
): Promise<PlaceSearchResult[]> {
  const params = new URLSearchParams({ q: query, limit: '6' });
  if (biasCoords) {
    params.set('lat', String(biasCoords[0]));
    params.set('lon', String(biasCoords[1]));
  }

  const res = await fetch(`https://photon.komoot.io/api/?${params.toString()}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error('Photon search failed');

  const json = (await res.json()) as { features?: PhotonFeature[] };
  const features = json.features ?? [];

  return features
    .map((f) => {
      const coords = f.geometry?.coordinates;
      const p = f.properties ?? {};
      if (!coords || coords.length < 2) return null;
      const lng = Number(Number(coords[0]).toFixed(5));
      const lat = Number(Number(coords[1]).toFixed(5));
      if (!isValidLatLng(lat, lng)) return null;

      const primary = p.name || p.street || p.city || query;
      const regionParts = [p.city, p.county, p.state, p.country].filter(
        (part): part is string => Boolean(part) && part !== primary
      );
      const uniqueRegion = Array.from(new Set(regionParts));
      const shortName = uniqueRegion[0] ? `${primary}, ${uniqueRegion[0]}` : primary;
      const displayName = [primary, ...uniqueRegion].join(', ');

      return { displayName, shortName, lat, lng };
    })
    .filter((item): item is PlaceSearchResult => item !== null);
}

async function searchViaNominatim(query: string): Promise<PlaceSearchResult[]> {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=6&addressdetails=0&q=${encodeURIComponent(
    query
  )}`;

  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error('Nominatim search failed');

  const data = (await res.json()) as Array<{
    display_name: string;
    lat: string;
    lon: string;
  }>;

  return data
    .map((item) => {
      const parts = item.display_name.split(',').map((s) => s.trim());
      return {
        displayName: item.display_name,
        shortName: parts.slice(0, 2).join(', '),
        lat: Number(Number(item.lat).toFixed(5)),
        lng: Number(Number(item.lon).toFixed(5)),
      };
    })
    .filter((item) => isValidLatLng(item.lat, item.lng));
}

/**
 * Searches places globally using Photon (OSM autocomplete) with soft city bias,
 * falling back cleanly to OpenStreetMap Nominatim. Never forces city suffix so
 * searching cities outside the current trip (e.g. "Garut" while on a Bali trip) works.
 */
export async function searchPlacesOnline(
  query: string,
  nearCity?: string
): Promise<PlaceSearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const biasCoords = nearCity ? getCityCenterCoords(nearCity) : undefined;

  try {
    const photonResults = await searchViaPhoton(trimmed, biasCoords);
    if (photonResults.length > 0) return photonResults;
  } catch {
    // fallback to Nominatim below
  }

  return searchViaNominatim(trimmed);
}
