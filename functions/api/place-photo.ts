/**
 * Cloudflare Pages Function: GET /api/place-photo?q=<place>&dest=<destination>&mapsUrl=<optional>
 * Multi-tier free place photo resolver (no paid API key required):
 *   Tier 1: Google Maps og:image (when a Google Maps URL is provided)
 *   Tier 2: Wikipedia ID & EN pageimages (high-res thumbnails for landmarks/cities)
 *   Tier 3: Wikimedia Commons image search (broad coverage for local Indonesian spots)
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
  const lower = url.toLowerCase();
  if (
    lower.includes('staticmap') ||
    lower.includes('googlelogo') ||
    lower.includes('maps_logo') ||
    lower.includes('favicon') ||
    lower.endsWith('.svg') ||
    lower.endsWith('.pdf') ||
    lower.endsWith('.ogg') ||
    lower.endsWith('.webm')
  ) {
    return false;
  }
  return true;
}

async function fetchGoogleMapsOgPhoto(mapsUrl: string): Promise<string | null> {
  if (!isSafeMapsUrl(mapsUrl)) return null;
  try {
    const res = await fetch(mapsUrl, {
      redirect: 'follow',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'text/html',
      },
    });
    if (!res.ok) return null;
    const html = (await res.text()).slice(0, 60000);
    const match =
      html.match(/property="og:image"\s+content="([^"]+)"/i) ??
      html.match(/content="([^"]+)"\s+property="og:image"/i);
    if (!match?.[1]) return null;
    const candidate = match[1].replace(/&amp;/g, '&');
    if (
      isGoodPhotoUrl(candidate) &&
      (candidate.includes('googleusercontent.com') || candidate.includes('ggpht.com'))
    ) {
      return candidate;
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchWikipediaPhoto(term: string, lang: 'id' | 'en'): Promise<string | null> {
  const url =
    `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*` +
    `&generator=search&gsrsearch=${encodeURIComponent(term)}&gsrlimit=3` +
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
          { index?: number; thumbnail?: { source?: string; width?: number; height?: number } }
        >;
      };
    };
    const pages = Object.values(data.query?.pages ?? {}).sort(
      (a, b) => (a.index ?? 99) - (b.index ?? 99)
    );
    for (const p of pages) {
      const src = p.thumbnail?.source ?? '';
      if (isGoodPhotoUrl(src)) return src;
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchWikimediaCommonsPhoto(term: string): Promise<string | null> {
  const url =
    `https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*` +
    `&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(term)}&gsrlimit=4` +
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
      const info = p.imageinfo?.[0];
      if (!info?.mime || !info.mime.startsWith('image/')) continue;
      if (info.mime.includes('svg')) continue;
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

  if (query.length < 2 && !mapsUrl) {
    return new Response(JSON.stringify({ photoUrl: null, source: 'none' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const cacheKey = `photo:${query.toLowerCase()}|${dest.toLowerCase()}`;
  const kv = context.env?.TRIP_SHARES;

  if (kv && query.length >= 2) {
    try {
      const cached = await kv.get(cacheKey);
      if (cached) {
        return new Response(cached, {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'public, max-age=86400',
          },
        });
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

  // Tier 2: Wikipedia ID -> EN (try clean short place name first if query is a full street address)
  if (!photoUrl && query.length >= 2) {
    const firstSegment = query.split(',')[0].trim();
    const strippedStreet = firstSegment.replace(/^(?:jl\.?|jalan)\s+/i, '').trim();
    const candidates = Array.from(
      new Set(
        [
          dest && !firstSegment.toLowerCase().includes(dest.toLowerCase())
            ? `${firstSegment} ${dest}`
            : firstSegment,
          strippedStreet && dest && !strippedStreet.toLowerCase().includes(dest.toLowerCase())
            ? `${strippedStreet} ${dest}`
            : strippedStreet,
          strippedStreet,
          firstSegment,
          query,
        ].filter((s) => s && s.length >= 2)
      )
    );

    for (const term of candidates) {
      photoUrl = (await fetchWikipediaPhoto(term, 'id')) ?? (await fetchWikipediaPhoto(term, 'en'));
      if (photoUrl) {
        source = 'wikipedia';
        break;
      }
    }

    // Tier 3: Wikimedia Commons search
    if (!photoUrl) {
      for (const term of candidates.slice(0, 2)) {
        photoUrl = await fetchWikimediaCommonsPhoto(term);
        if (photoUrl) {
          source = 'wikimedia';
          break;
        }
      }
    }
  }

  const payload = JSON.stringify({ photoUrl, source });
  if (kv && photoUrl && query.length >= 2) {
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
      'Cache-Control': 'public, max-age=86400',
    },
  });
}
