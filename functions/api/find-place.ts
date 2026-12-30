/**
 * Cloudflare Pages Function: GET /api/find-place?q=<query>
 * Real-world place search & pin resolver (zero LLM coordinate hallucination):
 *   Tier 1: Gemini + Google Maps Grounding ONLY when live grounding succeeds
 *   Tier 2: OpenStreetMap Nominatim + Photon in parallel (real coordinates & addresses, deduplicated)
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

const GEMINI_MAPS_MODEL = 'gemini-3.5-flash-lite';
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

/**
 * Tier 1: Gemini with live Google Maps Grounding ONLY.
 * Never falls back to ungrounded LLM guesses (which hallucinate addresses/coords).
 */
async function searchWithGeminiMaps(query: string, apiKey: string): Promise<PlaceCandidate[]> {
  const prompt = [
    `Find up to 5 real places matching "${query}" using Google Maps.`,
    'Do not force any specific city unless written in the query.',
    'Return ONLY a valid JSON array (no markdown, no explanation) with objects:',
    '[{"name":"Exact Place Name","address":"Short street/district/city address","lat":-6.4025,"lng":106.7942}]',
  ].join('\n');

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MAPS_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      tools: [{ googleMaps: {} }],
      generationConfig: { temperature: 0.1 },
    }),
  });

  if (!res.ok) return [];
  const data = (await res.json()) as GeminiResponse;
  const candidate = data.candidates?.[0];
  const rawText = candidate?.content?.parts?.map((p) => p.text ?? '').join('\n') ?? '';
  const groundingMaps = (candidate?.groundingMetadata?.groundingChunks ?? [])
    .map((c) => c.maps)
    .filter((m): m is NonNullable<GeminiGroundingChunk['maps']> => Boolean(m?.uri));

  // Require real Google Maps grounding chunks so we never return ungrounded LLM guesses
  if (groundingMaps.length === 0) return [];

  const parsedItems = extractJsonArray(rawText);
  const results: PlaceCandidate[] = [];

  for (let i = 0; i < parsedItems.length; i += 1) {
    const item = parsedItems[i];
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    const address = typeof item.address === 'string' ? item.address.trim() : '';
    const lat = Number(item.lat);
    const lng = Number(item.lng);
    if (!name || !isValidCoord(lat, lng)) continue;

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
      address: address || `${cleanLat}, ${cleanLng}`,
      lat: cleanLat,
      lng: cleanLng,
      mapsUrl: matchedChunk?.uri || buildFallbackMapsUrl(name, cleanLat, cleanLng),
      source: 'google_maps',
    });
  }

  return results.slice(0, 5);
}

async function queryNominatimRaw(term: string): Promise<PlaceCandidate[]> {
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&addressdetails=0&q=${encodeURIComponent(term)}`;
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
      const address = parts.slice(1, 5).join(', ') || display || `${roundCoord(lat)}, ${roundCoord(lng)}`;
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

    return results.slice(0, 5);
  } catch {
    return [];
  }
}

const GENERIC_PLACE_WORDS = new Set([
  'perumahan',
  'residence',
  'cluster',
  'komplek',
  'kompleks',
  'apartemen',
  'apartment',
  'hotel',
  'villa',
  'resort',
  'homestay',
  'guesthouse',
  'penginapan',
  'cafe',
  'kafe',
  'coffee',
  'kopi',
  'resto',
  'restoran',
  'restaurant',
  'warung',
  'rumah',
  'makan',
  'kedai',
  'wisata',
  'taman',
  'pantai',
  'jalan',
  'kota',
  'kabupaten',
  'kecamatan',
  'stasiun',
  'bandara',
  'terminal',
  'mall',
  'plaza',
  'park',
  'the',
  'and',
  'dan',
]);

function matchesQueryTokens(query: string, name: string, address: string): boolean {
  const allTokens = query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  if (allTokens.length === 0) return true;

  const specificTokens = allTokens.filter((w) => !GENERIC_PLACE_WORDS.has(w));
  const targetTokens = specificTokens.length > 0 ? specificTokens : allTokens;
  const hay = `${name} ${address}`.toLowerCase();
  return targetTokens.some((tok) => hay.includes(tok));
}

async function queryPhotonRaw(term: string): Promise<PlaceCandidate[]> {
  try {
    const url = `https://photon.komoot.io/api/?limit=5&q=${encodeURIComponent(term)}`;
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
      const cleanLat = roundCoord(lat);
      const cleanLng = roundCoord(lng);
      const address = addressParts.slice(0, 4).join(', ') || `${cleanLat}, ${cleanLng}`;
      if (!matchesQueryTokens(term, name, address)) continue;

      results.push({
        name,
        address,
        lat: cleanLat,
        lng: cleanLng,
        mapsUrl: buildFallbackMapsUrl(name, cleanLat, cleanLng),
        source: 'osm',
      });
    }
    return results.slice(0, 5);
  } catch {
    return [];
  }
}

function mergeAndDedupe(lists: PlaceCandidate[][]): PlaceCandidate[] {
  const merged: PlaceCandidate[] = [];
  for (const list of lists) {
    for (const item of list) {
      const isDuplicate = merged.some(
        (existing) =>
          Math.abs(existing.lat - item.lat) < 0.0015 &&
          Math.abs(existing.lng - item.lng) < 0.0015
      );
      if (!isDuplicate) {
        merged.push(item);
      }
      if (merged.length >= 5) return merged;
    }
  }
  return merged;
}

async function searchWithOpenMapDb(query: string): Promise<PlaceCandidate[]> {
  const [nominatim, photon] = await Promise.all([
    queryNominatimRaw(query),
    queryPhotonRaw(query),
  ]);
  return mergeAndDedupe([nominatim, photon]);
}

export async function onRequestGet(context: {
  request: Request;
  env: Env;
}): Promise<Response> {
  const reqUrl = new URL(context.request.url);
  const query = (reqUrl.searchParams.get('q') ?? '').trim();

  if (query.length < 2) {
    return new Response(JSON.stringify({ places: [], provider: 'none' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const cacheKey = `place_v2:${query.toLowerCase()}`;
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
      places = await searchWithGeminiMaps(query, geminiKey);
      if (places.length > 0) provider = 'google_maps';
    } catch {
      // fall through to Tier 2 (OpenStreetMap Nominatim + Photon)
    }
  }

  if (places.length === 0) {
    try {
      places = await searchWithOpenMapDb(query);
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
      'Cache-Control': places.length > 0 ? 'public, max-age=3600' : 'no-store',
    },
  });
}
