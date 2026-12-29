/**
 * Cloudflare Pages Function: GET /api/find-place?q=<query>&dest=<destination>
 * Multi-tier place search & pin resolver:
 *   Tier 1: Gemini 2.5 Flash + Google Maps Grounding (when GEMINI_API_KEY is configured)
 *   Tier 2: OpenStreetMap Nominatim (free fallback when Gemini key is absent or rate-limited)
 * Optional Cloudflare KV caching (TRIP_SHARES) to conserve quota.
 */

interface KvNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

interface Env {
  GEMINI_API_KEY?: string;
  TRIP_SHARES?: KvNamespaceLike;
}

export interface PlaceCandidate {
  name: string;
  address: string;
  lat: number;
  lng: number;
  mapsUrl: string;
  source: 'google_maps' | 'osm';
}

interface GeminiGroundingChunk {
  maps?: {
    uri?: string;
    title?: string;
    placeId?: string;
  };
}

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
    groundingMetadata?: {
      groundingChunks?: GeminiGroundingChunk[];
    };
  }>;
}

interface NominatimItem {
  display_name?: string;
  name?: string;
  lat?: string;
  lon?: string;
}

const CACHE_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function isValidCoord(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  if (lat === 0 && lng === 0) return false;
  return true;
}

function roundCoord(n: number): number {
  return Number(n.toFixed(5));
}

function buildFallbackMapsUrl(name: string, lat: number, lng: number): string {
  const label = name.trim();
  if (label) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${label} ${lat},${lng}`)}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}

function extractJsonArray(rawText: string): Array<{
  name?: string;
  address?: string;
  lat?: number;
  lng?: number;
}> {
  const cleaned = rawText
    .replace(/```json\s*/gi, '')
    .replace(/```/g, '')
    .trim();
  const start = cleaned.indexOf('[');
  const end = cleaned.lastIndexOf(']');
  if (start === -1 || end <= start) return [];
  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const GEMINI_MODEL = 'gemini-3.5-flash-lite';

async function searchWithGeminiMaps(
  query: string,
  dest: string,
  apiKey: string
): Promise<PlaceCandidate[]> {
  const destHint =
    dest && !query.toLowerCase().includes(dest.toLowerCase())
      ? `Context: user is planning a trip to "${dest}". ONLY use "${dest}" as a hint if "${query}" is generic/ambiguous and does NOT mention another city, district, airport, or station. If "${query}" specifies or refers to another city/area (e.g. departure point like Depok, Jakarta, Bandung, airport, or home address), NEVER force it into "${dest}" — return its true real-world location.`
      : '';

  const prompt = [
    `Find up to 3 real places matching: "${query}".`,
    destHint,
    'Provide the exact official place name, street/district/city address, and accurate latitude/longitude coordinates.',
    'Return ONLY a valid JSON array (no markdown, no explanation) with objects:',
    '[{"name":"Exact Place Name","address":"Short street/district/city address","lat":-6.4025,"lng":106.7942}]',
  ]
    .filter(Boolean)
    .join('\n');

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`;

  // Try Tier 1a: With Google Maps Grounding (when billing/grounding quota is available)
  let res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      tools: [{ googleMaps: {} }],
      generationConfig: { temperature: 0.1 },
    }),
  });

  // Fallback Tier 1b: Free-tier Gemini 3.5 Flash Lite without grounding tools
  if (!res.ok) {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.1 },
      }),
    });
  }

  if (!res.ok) return [];
  const data = (await res.json()) as GeminiResponse;
  const candidate = data.candidates?.[0];
  const rawText = candidate?.content?.parts?.map((p) => p.text ?? '').join('\n') ?? '';
  const groundingMaps = (candidate?.groundingMetadata?.groundingChunks ?? [])
    .map((c) => c.maps)
    .filter((m): m is NonNullable<GeminiGroundingChunk['maps']> => Boolean(m?.uri));

  const parsedItems = extractJsonArray(rawText);
  const results: PlaceCandidate[] = [];

  for (let i = 0; i < parsedItems.length; i += 1) {
    const item = parsedItems[i];
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    const address = typeof item.address === 'string' ? item.address.trim() : '';
    const lat = Number(item.lat);
    const lng = Number(item.lng);
    if (!name || !isValidCoord(lat, lng)) continue;

    // Match Google Maps grounding URI by title similarity or positional fallback
    const matchedChunk =
      groundingMaps.find(
        (g) =>
          g.title &&
          (g.title.toLowerCase().includes(name.toLowerCase()) ||
            name.toLowerCase().includes(g.title.toLowerCase()))
      ) ?? groundingMaps[i];

    const cleanLat = roundCoord(lat);
    const cleanLng = roundCoord(lng);

    results.push({
      name,
      address: address || dest || `${cleanLat}, ${cleanLng}`,
      lat: cleanLat,
      lng: cleanLng,
      mapsUrl:
        matchedChunk?.uri ||
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          address ? `${name}, ${address}` : `${name} ${cleanLat},${cleanLng}`
        )}`,
      source: 'google_maps',
    });
  }

  return results.slice(0, 3);
}

async function queryNominatimRaw(term: string, fallbackDest: string): Promise<PlaceCandidate[]> {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=4&addressdetails=0&q=${encodeURIComponent(term)}`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'TripFlow-PWA/1.0 (https://tripflow-pwa.pages.dev)',
      Accept: 'application/json',
      'Accept-Language': 'id,en;q=0.8',
    },
  });

  if (!res.ok) return [];
  const items = (await res.json()) as NominatimItem[];
  const results: PlaceCandidate[] = [];

  for (const item of items) {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    if (!isValidCoord(lat, lng)) continue;
    const display = (item.display_name ?? '').trim();
    const parts = display.split(',').map((p) => p.trim()).filter(Boolean);
    const name = (item.name ?? '').trim() || parts[0] || term;
    const address = parts.slice(1, 4).join(', ') || display || fallbackDest;
    const cleanLat = roundCoord(lat);
    const cleanLng = roundCoord(lng);

    results.push({
      name,
      address,
      lat: cleanLat,
      lng: cleanLng,
      mapsUrl: buildFallbackMapsUrl(name, cleanLat, cleanLng),
      source: 'osm',
    });
  }

  return results.slice(0, 4);
}

async function queryPhotonRaw(term: string, fallbackDest: string): Promise<PlaceCandidate[]> {
  const url = `https://photon.komoot.io/api/?limit=4&q=${encodeURIComponent(term)}`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    features?: Array<{
      geometry?: { coordinates?: [number, number] };
      properties?: {
        name?: string;
        street?: string;
        district?: string;
        city?: string;
        state?: string;
        country?: string;
      };
    }>;
  };

  const results: PlaceCandidate[] = [];
  for (const feat of data.features ?? []) {
    const coords = feat.geometry?.coordinates;
    if (!coords || coords.length < 2) continue;
    const lng = Number(coords[0]);
    const lat = Number(coords[1]);
    if (!isValidCoord(lat, lng)) continue;
    const p = feat.properties ?? {};
    const name = (p.name ?? '').trim() || term;
    const addressParts = [p.street, p.district, p.city, p.state, p.country].filter(
      (v): v is string => Boolean(v && v.trim())
    );
    const address = addressParts.slice(0, 3).join(', ') || fallbackDest;
    const cleanLat = roundCoord(lat);
    const cleanLng = roundCoord(lng);

    results.push({
      name,
      address,
      lat: cleanLat,
      lng: cleanLng,
      mapsUrl: buildFallbackMapsUrl(name, cleanLat, cleanLng),
      source: 'osm',
    });
  }
  return results.slice(0, 4);
}

async function searchWithNominatim(query: string, dest: string): Promise<PlaceCandidate[]> {
  // Always search the exact user query first so departure cities (e.g. Depok on a Garut trip)
  // are never forcibly dragged into the trip destination.
  const direct = await queryNominatimRaw(query, dest);
  if (direct.length > 0) return direct;

  // Fuzzy OSM fallback via Photon on exact query
  const photonDirect = await queryPhotonRaw(query, dest);
  if (photonDirect.length > 0) return photonDirect;

  // Only append destination as a last resort for ambiguous local keywords
  const hasDestContext = Boolean(dest && !query.toLowerCase().includes(dest.toLowerCase()));
  if (hasDestContext && !query.includes(',')) {
    return queryNominatimRaw(`${query}, ${dest}`, dest);
  }

  return [];
}

export async function onRequestGet(context: {
  request: Request;
  env: Env;
}): Promise<Response> {
  const reqUrl = new URL(context.request.url);
  const query = (reqUrl.searchParams.get('q') ?? '').trim();
  const dest = (reqUrl.searchParams.get('dest') ?? '').trim();

  if (query.length < 2) {
    return new Response(JSON.stringify({ places: [], provider: 'none' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const cacheKey = `place:${query.toLowerCase()}|${dest.toLowerCase()}`;
  const kv = context.env?.TRIP_SHARES;

  if (kv) {
    try {
      const cached = await kv.get(cacheKey);
      if (cached) {
        return new Response(cached, {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'public, max-age=3600',
          },
        });
      }
    } catch {
      // continue without KV cache
    }
  }

  let places: PlaceCandidate[] = [];
  let provider: 'google_maps' | 'osm' | 'none' = 'none';

  const geminiKey = context.env?.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    try {
      places = await searchWithGeminiMaps(query, dest, geminiKey);
      if (places.length > 0) provider = 'google_maps';
    } catch {
      // silently fall through to Tier 2 (Nominatim OSM)
    }
  }

  if (places.length === 0) {
    try {
      places = await searchWithNominatim(query, dest);
      if (places.length > 0) provider = 'osm';
    } catch {
      // return empty gracefully
    }
  }

  const payload = JSON.stringify({ places, provider });
  if (kv && places.length > 0) {
    try {
      await kv.put(cacheKey, payload, { expirationTtl: CACHE_TTL_SECONDS });
    } catch {
      // ignore KV write error
    }
  }

  return new Response(payload, {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
