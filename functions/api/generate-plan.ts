/**
 * Cloudflare Pages Function: POST /api/generate-plan
 * Multi-tier realtime itinerary generator:
 *   Tier 1a: Gemini 3.5 Flash Lite + Google Search Grounding (if grounding quota available)
 *   Tier 1b: Gemini 3.5 Flash Lite Free Tier (no tools)
 *   Tier 2 : Groq (openai/gpt-oss-20b -> qwen/qwen3.8-27b)
 * Client automatically falls back to Tier 3 (local offlineGenerator) on failure/offline.
 */

interface KvNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

interface Env {
  GEMINI_API_KEY?: string;
  GROQ_API_KEY?: string;
  TRIP_SHARES?: KvNamespaceLike;
}

interface PlanRequestBody {
  destination?: string;
  origin?: string;
  transportMode?: 'car' | 'public';
  days?: number;
  travelers?: number;
  style?: string;
  lang?: 'id' | 'en';
  variationSeed?: number;
}

interface RawAiActivity {
  dayNumber?: number;
  time?: string;
  title?: string;
  category?: string;
  location?: string;
  lat?: number;
  lng?: number;
  estimatedCost?: number;
  notes?: string;
}

interface RawOriginTravel {
  tollCost?: number;
  fuelCost?: number;
  ticketCost?: number;
  distanceKm?: number;
  summary?: string;
}

interface RawAiPlan {
  tripName?: string;
  activities?: RawAiActivity[];
  packingItems?: Array<{ text?: string; category?: string }>;
  originTravel?: RawOriginTravel;
}

const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const GROQ_MODELS = ['openai/gpt-oss-20b', 'qwen/qwen3.8-27b'];
const CACHE_TTL_SECONDS = 60 * 60 * 24; // 24 hours

const VALID_ACTIVITY_CATS = new Set([
  'Wisata',
  'Kuliner',
  'Transport',
  'Hotel',
  'Belanja',
  'Lainnya',
]);

const VALID_PACKING_CATS = new Set([
  'Dokumen',
  'Pakaian',
  'Elektronik',
  'Kesehatan',
  'Lainnya',
]);

function isValidCoord(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

function buildPrompt(
  destination: string,
  days: number,
  travelers: number,
  style: string,
  lang: 'id' | 'en',
  variationSeed: number,
  origin?: string,
  transportMode: 'car' | 'public' = 'car'
): string {
  const stopsPerDay = style === 'Santai & Healing' ? 2 : 3;
  const languageHint = lang === 'en' ? 'English' : 'Bahasa Indonesia';
  const variationHint =
    variationSeed > 0
      ? `Provide an alternative fresh set of places (variation #${variationSeed + 1}), avoiding generic defaults.`
      : '';

  const originInstruction =
    origin && origin.length >= 2
      ? transportMode === 'car'
        ? [
            `The travelers depart by private car from "${origin}" to "${destination}".`,
            `Use Google Search to check the latest official toll road tariff (Golongan I) and road distance from "${origin}" to "${destination}".`,
            'Include an "originTravel" object with ROUND-TRIP (PP) "tollCost" (IDR integer), ROUND-TRIP "fuelCost" (IDR integer, assuming ~12 km/L and latest Pertalite/Pertamax price), "ticketCost" (0 unless ferry/flight is required across islands/abroad, total for all travelers), one-way "distanceKm" (integer), and a concise 1-line "summary" in the requested language mentioning the toll route/distance.',
          ].join(' ')
        : [
            `The travelers depart by train/bus/flight from "${origin}" to "${destination}".`,
            `Use Google Search to check realistic ROUND-TRIP (PP) ticket prices for ${travelers} traveler(s).`,
            'Include an "originTravel" object with "tollCost":0, "fuelCost":0, "ticketCost" (IDR integer total for all travelers), one-way "distanceKm" (integer), and a concise 1-line "summary" in the requested language.',
          ].join(' ')
      : '';

  const schemaExample =
    origin && origin.length >= 2
      ? '{"tripName":"...","originTravel":{"tollCost":150000,"fuelCost":260000,"ticketCost":0,"distanceKm":155,"summary":"..."},"activities":[{"dayNumber":1,"time":"09:00","title":"...","category":"Wisata","location":"...","lat":-6.65,"lng":106.88,"estimatedCost":150000,"notes":"..."}],"packingItems":[{"text":"...","category":"Pakaian"}]}'
      : '{"tripName":"...","activities":[{"dayNumber":1,"time":"09:00","title":"...","category":"Wisata","location":"...","lat":-6.65,"lng":106.88,"estimatedCost":150000,"notes":"..."}],"packingItems":[{"text":"...","category":"Pakaian"}]}';

  return [
    `Create a realistic ${days}-day travel itinerary for "${destination}" for ${travelers} traveler(s), style: "${style}".`,
    `Write titles and short practical notes in ${languageHint}. ${variationHint}`,
    originInstruction,
    `Include ${stopsPerDay} real, well-known places/restaurants per day with realistic 2026 estimated costs in Indonesian Rupiah (IDR, integer, total for ${travelers} traveler(s)).`,
    'Include accurate latitude & longitude coordinates for each place.',
    'Also include 6 practical packing items tailored to this destination.',
    'Allowed activity categories: "Wisata", "Kuliner", "Transport", "Hotel", "Belanja", "Lainnya".',
    'Allowed packing categories: "Dokumen", "Pakaian", "Elektronik", "Kesehatan", "Lainnya".',
    'Return ONLY valid JSON (no markdown fences, no commentary) matching this exact schema:',
    schemaExample,
  ]
    .filter(Boolean)
    .join('\n');
}

function extractJsonObject(rawText: string): RawAiPlan | null {
  const cleaned = rawText
    .replace(/```json\s*/gi, '')
    .replace(/```/g, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as RawAiPlan;
  } catch {
    return null;
  }
}

function sanitizePlan(
  raw: RawAiPlan | null,
  destination: string,
  days: number,
  origin?: string,
  transportMode: 'car' | 'public' = 'car'
): {
  tripName: string;
  originTravel?: {
    origin: string;
    mode: 'car' | 'public';
    tollCost: number;
    fuelCost: number;
    ticketCost: number;
    totalCost: number;
    distanceKm?: number;
    summary: string;
  };
  activities: Array<{
    dayNumber: number;
    sortOrder: number;
    time: string;
    title: string;
    category: string;
    location: string;
    lat?: number;
    lng?: number;
    estimatedCost: number;
    notes: string;
  }>;
  packingItems: Array<{ text: string; category: string }>;
} | null {
  if (!raw || !Array.isArray(raw.activities) || raw.activities.length === 0) return null;

  const perDayCount = new Map<number, number>();
  const activities = raw.activities
    .map((a) => {
      const dayNum = Math.min(days, Math.max(1, Math.round(Number(a.dayNumber) || 1)));
      const title = typeof a.title === 'string' ? a.title.trim() : '';
      if (!title) return null;

      const idx = perDayCount.get(dayNum) ?? 0;
      perDayCount.set(dayNum, idx + 1);

      const time =
        typeof a.time === 'string' && /^\d{2}:\d{2}$/.test(a.time.trim())
          ? a.time.trim()
          : idx === 0
            ? '09:00'
            : idx === 1
              ? '12:30'
              : '16:00';

      const cat =
        typeof a.category === 'string' && VALID_ACTIVITY_CATS.has(a.category)
          ? a.category
          : 'Wisata';

      const lat = Number(a.lat);
      const lng = Number(a.lng);
      const hasCoords = isValidCoord(lat, lng);

      return {
        dayNumber: dayNum,
        sortOrder: idx,
        time,
        title,
        category: cat,
        location:
          typeof a.location === 'string' && a.location.trim()
            ? a.location.trim()
            : destination,
        lat: hasCoords ? Number(lat.toFixed(5)) : undefined,
        lng: hasCoords ? Number(lng.toFixed(5)) : undefined,
        estimatedCost: Math.max(0, Math.round(Number(a.estimatedCost) || 0)),
        notes: typeof a.notes === 'string' ? a.notes.trim() : '',
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => a.dayNumber - b.dayNumber || a.time.localeCompare(b.time));

  if (activities.length === 0) return null;

  const packingItems = (Array.isArray(raw.packingItems) ? raw.packingItems : [])
    .map((p) => {
      const text = typeof p.text === 'string' ? p.text.trim() : '';
      if (!text) return null;
      const category =
        typeof p.category === 'string' && VALID_PACKING_CATS.has(p.category)
          ? p.category
          : 'Lainnya';
      return { text, category };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .slice(0, 12);

  const tripName =
    typeof raw.tripName === 'string' && raw.tripName.trim()
      ? raw.tripName.trim()
      : `${destination} ${days}D Trip`;

  let originTravel:
    | {
        origin: string;
        mode: 'car' | 'public';
        tollCost: number;
        fuelCost: number;
        ticketCost: number;
        totalCost: number;
        distanceKm?: number;
        summary: string;
      }
    | undefined;

  if (origin && origin.length >= 2 && raw.originTravel && typeof raw.originTravel === 'object') {
    const tollCost = Math.max(0, Math.round((Number(raw.originTravel.tollCost) || 0) / 1000) * 1000);
    const fuelCost = Math.max(0, Math.round((Number(raw.originTravel.fuelCost) || 0) / 1000) * 1000);
    const ticketCost = Math.max(
      0,
      Math.round((Number(raw.originTravel.ticketCost) || 0) / 1000) * 1000
    );
    const totalCost = tollCost + fuelCost + ticketCost;
    const rawDist = Math.round(Number(raw.originTravel.distanceKm) || 0);
    const summary =
      typeof raw.originTravel.summary === 'string' ? raw.originTravel.summary.trim() : '';

    if (totalCost > 0 || summary) {
      originTravel = {
        origin,
        mode: transportMode,
        tollCost,
        fuelCost,
        ticketCost,
        totalCost,
        distanceKm: rawDist > 0 ? rawDist : undefined,
        summary: summary || `${origin} ↔ ${destination}`,
      };
    }
  }

  return { tripName, originTravel, activities, packingItems };
}

async function generateWithGemini(prompt: string, apiKey: string): Promise<RawAiPlan | null> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`;

  // Tier 1a: Try with Google Search Grounding for realtime prices & places
  let res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      tools: [{ google_search: {} }],
      generationConfig: { temperature: 0.4 },
    }),
  });

  // Tier 1b: Free-tier Gemini 3.5 Flash Lite without grounding tools
  if (!res.ok) {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.4 },
      }),
    });
  }

  if (!res.ok) return null;
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('\n') ?? '';
  return extractJsonObject(text);
}

async function generateWithGroq(prompt: string, apiKey: string): Promise<RawAiPlan | null> {
  for (const model of GROQ_MODELS) {
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: 'system',
              content:
                'You are a travel itinerary planner. Always reply with valid raw JSON only.',
            },
            { role: 'user', content: prompt },
          ],
          temperature: 0.4,
        }),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content ?? '';
      const parsed = extractJsonObject(text);
      if (parsed) return parsed;
    } catch {
      // try next Groq model
    }
  }
  return null;
}

export async function onRequestPost(context: {
  request: Request;
  env: Env;
}): Promise<Response> {
  try {
    const body = (await context.request.json()) as PlanRequestBody;
    const destination = (body.destination ?? '').trim();
    const origin = (body.origin ?? '').trim().slice(0, 60);
    const transportMode: 'car' | 'public' = body.transportMode === 'public' ? 'public' : 'car';
    const days = Math.min(10, Math.max(1, Math.round(Number(body.days) || 3)));
    const travelers = Math.min(20, Math.max(1, Math.round(Number(body.travelers) || 2)));
    const style = (body.style ?? 'Eksplorasi & Kuliner').trim();
    const lang: 'id' | 'en' = body.lang === 'en' ? 'en' : 'id';
    const variationSeed = Math.max(0, Math.round(Number(body.variationSeed) || 0));

    if (destination.length < 2) {
      return new Response(JSON.stringify({ error: 'Invalid destination' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const kv = context.env?.TRIP_SHARES;
    const originKey = origin ? `${origin.toLowerCase()}:${transportMode}` : 'none';
    const cacheKey = `plan:${destination.toLowerCase()}|${originKey}|${days}|${travelers}|${style}|${lang}`;

    if (kv && variationSeed === 0) {
      try {
        const cached = await kv.get(cacheKey);
        if (cached) {
          return new Response(cached, {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      } catch {
        // continue without KV cache
      }
    }

    const prompt = buildPrompt(
      destination,
      days,
      travelers,
      style,
      lang,
      variationSeed,
      origin || undefined,
      transportMode
    );
    let sanitized = null;
    let provider: 'gemini' | 'groq' | 'none' = 'none';

    const geminiKey = context.env?.GEMINI_API_KEY?.trim();
    if (geminiKey) {
      try {
        const rawGemini = await generateWithGemini(prompt, geminiKey);
        sanitized = sanitizePlan(rawGemini, destination, days, origin || undefined, transportMode);
        if (sanitized) provider = 'gemini';
      } catch {
        // fall through to Tier 2 Groq
      }
    }

    const groqKey = context.env?.GROQ_API_KEY?.trim();
    if (!sanitized && groqKey) {
      try {
        const rawGroq = await generateWithGroq(prompt, groqKey);
        sanitized = sanitizePlan(rawGroq, destination, days, origin || undefined, transportMode);
        if (sanitized) provider = 'groq';
      } catch {
        // fall through to client offline fallback
      }
    }

    if (!sanitized) {
      return new Response(JSON.stringify({ plan: null, provider: 'none' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const payload = JSON.stringify({ plan: sanitized, provider });
    if (kv && variationSeed === 0) {
      try {
        await kv.put(cacheKey, payload, { expirationTtl: CACHE_TTL_SECONDS });
      } catch {
        // ignore KV write failure
      }
    }

    return new Response(payload, {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch {
    return new Response(JSON.stringify({ plan: null, provider: 'none' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
