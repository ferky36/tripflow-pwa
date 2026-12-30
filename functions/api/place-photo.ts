/**
 * Cloudflare Pages Function: GET /api/place-photo?q=<place>&dest=<destination>&mapsUrl=<optional>
 * High-accuracy, zero-AI-quota free place photo resolver:
 *   Tier 1: Google Maps og:image (real place photo when a Google Maps URL is present)
 *   Tier 2: Wikipedia ID & EN pageimages (strictly filtered: real JPEG/WebP photos only,
 *           rejecting SVGs, logos, emblems, flags, and locator maps + title relevance check)
 *   Tier 3: Wikimedia Commons bitmap photo search (strictly photographic JPEG/WebP + title relevance)
 * Cached in Cloudflare KV (TRIP_SHARES) for 30 days.
 */

interface KvNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

interface Env {
  TRIP_SHARES?: KvNamespaceLike;
}

const CACHE_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
const UA = 'TripFlow-PWA/1.0 (https://tripflow-pwa.pages.dev)';

const ALLOWED_MAPS_HOSTS = new Set([
  'maps.app.goo.gl',
  'goo.gl',
  'maps.google.com',
  'google.com',
  'www.google.com',
]);

const NON_PHOTO_PATTERNS = [
  '.svg', // catches both .svg and Wikimedia's rendered .svg.png
  'staticmap',
  'googlelogo',
  'maps_logo',
  'default-user',
  '/ogw/',
  'favicon',
  'locator',
  'location_map',
  'locator_map',
  '_in_indonesia',
  '_map.',
  'peta_',
  '_peta',
  'lambang',
  'logo_',
  '_logo',
  'coat_of_arms',
  'emblem',
  'flag_of',
  'bendera',
  'seal_of',
  'crest',
  'insignia',
  'badge',
  'icon',
  'diagram',
  'chart',
  'blank_',
  '.pdf',
  '.ogg',
  '.webm',
  '.gif',
];

const STOP_WORDS = new Set([
  'jl',
  'jalan',
  'no',
  'nomor',
  'kota',
  'kabupaten',
  'kecamatan',
  'kelurahan',
  'provinsi',
  'daerah',
  'istimewa',
  'di',
  'ke',
  'dan',
  'the',
  'of',
  'in',
  'at',
  'and',
  'park',
  'hotel',
  'resto',
  'restoran',
  'warung',
  'kedai',
  'cafe',
  'kafe',
  'rumah',
  'makan',
  'wisata',
]);

function isSafeMapsUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' && ALLOWED_MAPS_HOSTS.has(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function isGoodPhotoUrl(url: string): boolean {
  if (!url || !url.startsWith('https://')) return false;
  const lower = decodeURIComponent(url).toLowerCase();
  for (const bad of NON_PHOTO_PATTERNS) {
    if (lower.includes(bad)) return false;
  }
  // For Wikimedia/Wikipedia thumbnails, enforce real photographic formats (JPEG/WebP),
  // rejecting transparent PNG logos, emblems, and locator maps.
  if (lower.includes('wikimedia.org') || lower.includes('wikipedia.org')) {
    if (!/\.(?:jpe?g|webp)(?:[?#]|$)/i.test(lower)) return false;
  }
  return true;
}

function extractSignificantTokens(text: string, dest: string): string[] {
  const destTokens = new Set(
    dest
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3)
  );
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w) && !destTokens.has(w));
}

function isTitleRelevant(query: string, dest: string, candidateTitle: string): boolean {
  const tokens = extractSignificantTokens(query, dest);
  if (tokens.length === 0) return true;
  const normalized = candidateTitle.toLowerCase().replace(/[^a-z0-9\s]/g, ' ');
  const matchedCount = tokens.filter((tok) => normalized.includes(tok)).length;
  // Require at least 1 strong token match, and at least 2 when query has 3+ distinct tokens
  const required = tokens.length >= 3 ? 2 : 1;
  return matchedCount >= required;
}

const CONSENT_COOKIE =
  'CONSENT=PENDING+987; SOCS=CAESHAgBEhJnd3NfMjAyMzA4MTAtMF9SQzIaAmVuIAEaBgiAo_CmBg';

function extractGooglePhotoFromHtml(html: string): string | null {
  const metaPatterns = [
    /property="og:image"\s+content="([^"]+)"/i,
    /content="([^"]+)"\s+property="og:image"/i,
    /itemprop="image"\s+content="([^"]+)"/i,
    /content="([^"]+)"\s+itemprop="image"/i,
  ];
  for (const re of metaPatterns) {
    const m = html.match(re);
    if (!m?.[1]) continue;
    const candidate = m[1].replace(/&amp;/g, '&');
    if (
      isGoodPhotoUrl(candidate) &&
      (candidate.includes('googleusercontent.com') || candidate.includes('ggpht.com'))
    ) {
      return candidate;
    }
  }
  return null;
}

async function fetchGoogleMapsOgPhoto(mapsUrl: string): Promise<string | null> {
  if (!isSafeMapsUrl(mapsUrl)) return null;

  const attempts: Array<{ ua: string; cookie?: string }> = [
    // Link-preview UA causes Google Maps to serve the real place photo in og:image
    // instead of a generic staticmap thumbnail.
    { ua: 'WhatsApp/2.23.20.0' },
    {
      ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      cookie: CONSENT_COOKIE,
    },
  ];

  for (const attempt of attempts) {
    try {
      const headers: Record<string, string> = {
        'User-Agent': attempt.ua,
        Accept: 'text/html',
      };
      if (attempt.cookie) headers.Cookie = attempt.cookie;

      let res = await fetch(mapsUrl, { redirect: 'follow', headers });
      if (res.url && res.url.includes('consent.google.com')) {
        try {
          const cont = new URL(res.url).searchParams.get('continue');
          if (cont && isSafeMapsUrl(cont)) {
            res = await fetch(cont, { redirect: 'follow', headers });
          }
        } catch {
          // continue with existing response
        }
      }
      if (!res.ok) continue;
      const html = (await res.text()).slice(0, 80000);
      const photo = extractGooglePhotoFromHtml(html);
      if (photo) return photo;
    } catch {
      // try next strategy
    }
  }
  return null;
}

async function fetchWikipediaPhoto(
  term: string,
  originalQuery: string,
  dest: string,
  lang: 'id' | 'en'
): Promise<string | null> {
  const url =
    `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*` +
    `&generator=search&gsrsearch=${encodeURIComponent(term)}&gsrlimit=4` +
    `&prop=pageimages&pithumbsize=640&piprop=thumbnail`;

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            title?: string;
            index?: number;
            thumbnail?: { source?: string; width?: number; height?: number };
          }
        >;
      };
    };
    const pages = Object.values(data.query?.pages ?? {}).sort(
      (a, b) => (a.index ?? 99) - (b.index ?? 99)
    );
    for (const p of pages) {
      const pageTitle = p.title ?? '';
      if (!isTitleRelevant(originalQuery, dest, pageTitle)) continue;
      const src = p.thumbnail?.source ?? '';
      if (isGoodPhotoUrl(src)) return src;
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchWikimediaCommonsPhoto(
  term: string,
  originalQuery: string,
  dest: string
): Promise<string | null> {
  const url =
    `https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*` +
    `&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(`${term} filetype:bitmap`)}&gsrlimit=6` +
    `&prop=imageinfo&iiprop=url|mime&iiurlwidth=640`;

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            title?: string;
            index?: number;
            imageinfo?: Array<{ thumburl?: string; url?: string; mime?: string }>;
          }
        >;
      };
    };
    const pages = Object.values(data.query?.pages ?? {}).sort(
      (a, b) => (a.index ?? 99) - (b.index ?? 99)
    );
    for (const p of pages) {
      const fileTitle = (p.title ?? '').replace(/^File:/i, '');
      if (!isTitleRelevant(originalQuery, dest, fileTitle)) continue;
      const info = p.imageinfo?.[0];
      if (!info?.mime || (info.mime !== 'image/jpeg' && info.mime !== 'image/webp')) continue;
      const src = info.thumburl || info.url || '';
      if (isGoodPhotoUrl(src)) return src;
    }
    return null;
  } catch {
    return null;
  }
}

export async function onRequestGet(context: {
  request: Request;
  env: Env;
}): Promise<Response> {
  const reqUrl = new URL(context.request.url);
  const query = (reqUrl.searchParams.get('q') ?? '').trim();
  const dest = (reqUrl.searchParams.get('dest') ?? '').trim();
  const mapsUrl = (reqUrl.searchParams.get('mapsUrl') ?? '').trim();
  const forceRefresh = reqUrl.searchParams.get('refresh') === '1';

  if (query.length < 2 && !mapsUrl) {
    return new Response(JSON.stringify({ photoUrl: null, source: 'none' }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
    });
  }

  const mapsKey = mapsUrl ? mapsUrl.slice(0, 120) : '';
  const cacheKey = `photo_v4:${query.toLowerCase()}|${dest.toLowerCase()}|${mapsKey}`;
  const kv = context.env?.TRIP_SHARES;

  if (kv && !forceRefresh && (query.length >= 2 || mapsKey)) {
    try {
      const cached = await kv.get(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached) as { photoUrl?: string | null };
        if (parsed?.photoUrl) {
          return new Response(cached, {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              'Cache-Control': 'public, max-age=86400',
            },
          });
        }
      }
    } catch {
      // continue without KV cache
    }
  }

  let photoUrl: string | null = null;
  let source: 'google_maps' | 'wikipedia' | 'wikimedia' | 'none' = 'none';

  // Tier 1: Google Maps og:image (when a Google Maps URL is present)
  if (mapsUrl) {
    photoUrl = await fetchGoogleMapsOgPhoto(mapsUrl);
    if (photoUrl) source = 'google_maps';
  }

  // Tier 2: Wikipedia ID -> EN (strictly real JPEG/WebP photos + title relevance)
  if (!photoUrl && query.length >= 2) {
    const firstSegment = query.split(',')[0].trim();
    const strippedStreet = firstSegment.replace(/^(?:jl\.?|jalan)\s+/i, '').trim();
    const cleanPlace = strippedStreet || firstSegment;
    const candidates = Array.from(
      new Set(
        [
          cleanPlace,
          dest && !cleanPlace.toLowerCase().includes(dest.toLowerCase())
            ? `${cleanPlace} ${dest}`
            : cleanPlace,
        ].filter((s) => s && s.length >= 2)
      )
    );

    for (const term of candidates) {
      photoUrl =
        (await fetchWikipediaPhoto(term, cleanPlace, dest, 'id')) ??
        (await fetchWikipediaPhoto(term, cleanPlace, dest, 'en'));
      if (photoUrl) {
        source = 'wikipedia';
        break;
      }
    }

    // Tier 3: Wikimedia Commons real bitmap photographs (JPEG/WebP only + title relevance)
    if (!photoUrl) {
      for (const term of candidates) {
        photoUrl = await fetchWikimediaCommonsPhoto(term, cleanPlace, dest);
        if (photoUrl) {
          source = 'wikimedia';
          break;
        }
      }
    }
  }

  const payload = JSON.stringify({ photoUrl, source });
  // Only cache positive hits in KV (never poison 30-day cache with null results)
  if (kv && photoUrl && (query.length >= 2 || mapsKey)) {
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
      'Cache-Control': photoUrl ? 'public, max-age=86400' : 'no-store',
    },
  });
}
