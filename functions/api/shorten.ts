/**
 * Cloudflare Pages Function: /api/shorten
 * Self-hosted, zero-third-party link shortener backed by Cloudflare KV (`TRIP_SHARES`).
 *
 * - POST { url } -> validates TripFlow share URL (#t=... or #trip=...), stores hash in KV
 *   with 30-day TTL, and returns `{ shortUrl: "<origin>/s/<id>", id, provider: "kv" }`.
 * - GET ?id=<id> -> returns `{ hash }` from KV so the PWA can decode & import the trip.
 */

interface KVNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

interface Env {
  TRIP_SHARES?: KVNamespaceLike;
}

const ID_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
const ID_PATTERN = /^[A-Za-z0-9]{4,16}$/;
const KV_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
const MAX_URL_LENGTH = 65536;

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
  if (!raw || raw.length > MAX_URL_LENGTH) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (!u.hash.startsWith('#t=') && !u.hash.startsWith('#trip=')) return null;
    return u;
  } catch {
    return null;
  }
}

export async function onRequestPost(context: {
  request: Request;
  env: Env;
}): Promise<Response> {
  if (!context.env?.TRIP_SHARES) {
    return jsonResponse(
      { error: 'TRIP_SHARES KV binding is not configured', code: 'KV_NOT_BOUND' },
      503
    );
  }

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

  try {
    let id = randomShortId(7);
    const existing = await context.env.TRIP_SHARES.get(`trip:${id}`);
    if (existing) {
      id = randomShortId(8);
    }

    await context.env.TRIP_SHARES.put(`trip:${id}`, target.hash, {
      expirationTtl: KV_TTL_SECONDS,
    });

    return jsonResponse({
      shortUrl: `${target.origin}/s/${id}`,
      id,
      provider: 'kv',
    });
  } catch {
    return jsonResponse({ error: 'Failed to store short link' }, 502);
  }
}

export async function onRequestGet(context: {
  request: Request;
  env: Env;
}): Promise<Response> {
  if (!context.env?.TRIP_SHARES) {
    return jsonResponse(
      { error: 'TRIP_SHARES KV binding is not configured', code: 'KV_NOT_BOUND' },
      503
    );
  }

  const reqUrl = new URL(context.request.url);
  const id = reqUrl.searchParams.get('id')?.trim() ?? '';
  if (!ID_PATTERN.test(id)) {
    return jsonResponse({ error: 'Invalid short link ID' }, 400);
  }

  try {
    const hash = await context.env.TRIP_SHARES.get(`trip:${id}`);
    if (!hash) {
      return jsonResponse({ error: 'Short link expired or not found' }, 404);
    }
    return jsonResponse({ hash }, 200, 'public, max-age=3600');
  } catch {
    return jsonResponse({ error: 'Failed to read short link' }, 502);
  }
}
