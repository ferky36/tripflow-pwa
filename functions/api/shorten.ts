/**
 * Cloudflare Pages Function: /api/shorten
 * - POST { url } -> creates a short share link (uses optional KV binding TRIP_SHARES if present,
 *   otherwise zero-config is.gd / tinyurl.com server-side with strict validation).
 * - GET ?id=<kvId> -> resolves a KV-backed short trip hash.
 * - GET ?resolve=<shortUrl> -> follows a shortener redirect (strict allowlist) so the
 *   "Receive Trip" paste box can import shortened links directly inside the PWA.
 */

interface KVNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

interface Env {
  TRIP_SHARES?: KVNamespaceLike;
}

const ALLOWED_SHORTENER_HOSTS = new Set([
  'da.gd',
  'is.gd',
  'v.gd',
  'tinyurl.com',
  'www.tinyurl.com',
]);
const ID_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
const KV_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

function jsonResponse(body: unknown, status = 200, cacheControl = 'no-store'): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': cacheControl,
    },
  });
}

function randomShortId(length = 7): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += ID_CHARS[bytes[i] % ID_CHARS.length];
  }
  return out;
}

function isValidTripShareUrl(raw: string): URL | null {
  if (!raw || raw.length > 16000) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (!u.hash.startsWith('#t=') && !u.hash.startsWith('#trip=')) return null;
    return u;
  } catch {
    return null;
  }
}

function isAllowedShortenerUrl(raw: string): URL | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (!ALLOWED_SHORTENER_HOSTS.has(u.hostname.toLowerCase())) return null;
    return u;
  } catch {
    return null;
  }
}

/**
 * Ad-free shortener chain (direct 301/302 redirects preserving #t= hash fragments,
 * zero mobile interstitial ads on iOS Safari & Android Chrome).
 */
async function shortenExternal(longUrl: string): Promise<string | null> {
  const encoded = encodeURIComponent(longUrl);
  const providers: Array<{ url: string; prefix: string }> = [
    { url: `https://da.gd/s?url=${encoded}`, prefix: 'https://da.gd/' },
    { url: `https://is.gd/create.php?format=simple&url=${encoded}`, prefix: 'https://is.gd/' },
    { url: `https://v.gd/create.php?format=simple&url=${encoded}`, prefix: 'https://v.gd/' },
  ];

  for (const provider of providers) {
    try {
      const res = await fetch(provider.url, {
        method: 'GET',
        headers: {
          Accept: 'text/plain',
          'User-Agent': 'Mozilla/5.0 (compatible; TripFlow/1.0)',
        },
      });
      if (res.ok) {
        const text = (await res.text()).trim();
        if (text.startsWith(provider.prefix)) return text;
      }
    } catch {
      // try next ad-free provider
    }
  }

  return null;
}

export async function onRequestPost(context: {
  request: Request;
  env: Env;
}): Promise<Response> {
  let payload: { url?: string };
  try {
    payload = (await context.request.json()) as { url?: string };
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  const target = isValidTripShareUrl(payload.url?.trim() ?? '');
  if (!target) {
    return jsonResponse({ error: 'Invalid TripFlow share URL' }, 400);
  }

  // Optional native Cloudflare KV storage (zero third-party dependency if bound)
  if (context.env?.TRIP_SHARES) {
    try {
      const id = randomShortId(7);
      await context.env.TRIP_SHARES.put(`trip:${id}`, target.hash, {
        expirationTtl: KV_TTL_SECONDS,
      });
      const base = `${target.origin}${target.pathname}`;
      return jsonResponse({ shortUrl: `${base}#s=${id}`, provider: 'kv' });
    } catch {
      // fall through to external shortener
    }
  }

  const shortUrl = await shortenExternal(target.toString());
  if (shortUrl) {
    return jsonResponse({ shortUrl, provider: 'external' });
  }

  return jsonResponse({ error: 'Shortener unavailable' }, 502);
}

export async function onRequestGet(context: {
  request: Request;
  env: Env;
}): Promise<Response> {
  const reqUrl = new URL(context.request.url);
  const id = reqUrl.searchParams.get('id')?.trim();
  if (id) {
    if (!/^[A-Za-z0-9]{4,16}$/.test(id) || !context.env?.TRIP_SHARES) {
      return jsonResponse({ error: 'Short link not found' }, 404);
    }
    const hash = await context.env.TRIP_SHARES.get(`trip:${id}`);
    if (!hash) return jsonResponse({ error: 'Short link expired or not found' }, 404);
    return jsonResponse({ hash }, 200, 'public, max-age=3600');
  }

  const rawResolve = reqUrl.searchParams.get('resolve')?.trim() ?? '';
  const target = isAllowedShortenerUrl(rawResolve);
  if (!target) {
    return jsonResponse({ error: 'Unsupported short link host' }, 400);
  }

  try {
    let currentUrl = target.toString();
    for (let hop = 0; hop < 4; hop++) {
      const upstream = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
          Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
        },
      });
      const loc = upstream.headers.get('location') || upstream.headers.get('x-lighttpd-longurl');
      if (!loc) break;
      const nextUrl = new URL(loc, currentUrl).toString();
      if (
        nextUrl.includes('#t=') ||
        nextUrl.includes('#trip=') ||
        nextUrl.includes('#s=')
      ) {
        return jsonResponse({ resolvedUrl: nextUrl }, 200, 'public, max-age=3600');
      }
      const nextParsed = isAllowedShortenerUrl(nextUrl);
      if (!nextParsed) break;
      currentUrl = nextParsed.toString();
    }
    return jsonResponse({ error: 'Not a valid TripFlow short link' }, 404);
  } catch {
    return jsonResponse({ error: 'Failed to resolve short link' }, 502);
  }
}
