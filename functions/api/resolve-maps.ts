/**
 * Cloudflare Pages Function: GET /api/resolve-maps?url=https://maps.app.goo.gl/...
 * Follows Google Maps short-link redirects server-side (no CORS) with strict SSRF allowlist.
 */

const ALLOWED_HOSTS = new Set([
  'maps.app.goo.gl',
  'goo.gl',
  'maps.google.com',
  'google.com',
  'www.google.com',
]);

function isAllowedMapsUrl(raw: string): URL | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:') return null;
    if (!ALLOWED_HOSTS.has(u.hostname.toLowerCase())) return null;
    if (u.hostname === 'goo.gl' && !u.pathname.startsWith('/maps')) return null;
    return u;
  } catch {
    return null;
  }
}

function extractFromText(text: string): { lat: number; lng: number } | null {
  const patterns = [
    /@(-?\d+\.\d+),(-?\d+\.\d+)/,
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/,
    /[?&](?:q|query|ll)=(-?\d+\.\d+),(-?\d+\.\d+)/,
    /center=(-?\d+\.\d+)(?:%2C|,)(-?\d+\.\d+)/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (!Number.isNaN(lat) && !Number.isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        return { lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) };
      }
    }
  }
  return null;
}

function extractPlaceName(resolvedUrl: string): string | undefined {
  const m = resolvedUrl.match(/\/maps\/place\/([^/@?]+)/i);
  if (!m?.[1]) return undefined;
  try {
    return decodeURIComponent(m[1].replace(/\+/g, ' ')).trim();
  } catch {
    return m[1].replace(/\+/g, ' ').trim();
  }
}

export async function onRequestGet(context: { request: Request }): Promise<Response> {
  const reqUrl = new URL(context.request.url);
  const rawTarget = reqUrl.searchParams.get('url')?.trim() ?? '';
  const target = isAllowedMapsUrl(rawTarget);

  if (!target) {
    return new Response(JSON.stringify({ error: 'Invalid Google Maps URL' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const upstream = await fetch(target.toString(), {
      method: 'GET',
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; TripFlowBot/1.0)',
        Accept: 'text/html,application/xhtml+xml',
      },
    });

    const finalUrl = upstream.url || target.toString();
    let coords = extractFromText(finalUrl);
    if (!coords) {
      const html = (await upstream.text()).slice(0, 60000);
      coords = extractFromText(html);
    }

    const placeName = extractPlaceName(finalUrl);

    return new Response(
      JSON.stringify({
        resolvedUrl: finalUrl,
        placeName,
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=86400',
        },
      }
    );
  } catch {
    return new Response(JSON.stringify({ error: 'Failed to resolve Google Maps link' }), {
      status: 502,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
