/**
 * Cloudflare Pages Function: GET /api/resolve-maps?url=https://maps.app.goo.gl/...
 * Follows Google Maps short-link redirects server-side (no CORS) with strict SSRF allowlist.
 * Supports both classic @lat,lng redirects and modern /data=!4m2!3m1!1s... links via
 * Google Maps' preloaded /maps/preview/place endpoint.
 */

const ALLOWED_HOSTS = new Set([
  'maps.app.goo.gl',
  'goo.gl',
  'maps.google.com',
  'google.com',
  'www.google.com',
]);

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const CONSENT_COOKIE =
  'CONSENT=PENDING+987; SOCS=CAESHAgBEhJnd3NfMjAyMzA4MTAtMF9SQzIaAmVuIAEaBgiAo_CmBg';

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

/**
 * Google Maps serves a generic SPA shell with staticmap center=37.0625,-95.677068 (US center)
 * when coordinates aren't hydrated in the initial HTML. Never mistake that for a real pin.
 */
function isDefaultUsPlaceholder(lat: number, lng: number): boolean {
  return Math.abs(lat - 37.0625) < 0.001 && Math.abs(lng - -95.677068) < 0.001;
}

function toCleanCoords(lat: number, lng: number): { lat: number; lng: number } | null {
  if (!isValidLatLng(lat, lng) || isDefaultUsPlaceholder(lat, lng)) return null;
  return { lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) };
}

function extractFromText(text: string): { lat: number; lng: number } | null {
  // Priority 1: Exact place pin coordinates (!8m2!3d<lat>!4d<lng> or !3d<lat>!4d<lng>)
  // Must take precedence over @lat,lng which is only the map viewport camera center.
  const exactPinMatches = [...text.matchAll(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/g)];
  for (let i = exactPinMatches.length - 1; i >= 0; i--) {
    const m = exactPinMatches[i];
    const coords = toCleanCoords(Number(m[1]), Number(m[2]));
    if (coords) return coords;
  }

  const fallbackPatterns = [
    /[?&](?:q|query|ll)=(-?\d+\.\d+),(-?\d+\.\d+)/,
    /@(-?\d+\.\d+),(-?\d+\.\d+)/,
    /center=(-?\d+\.\d+)(?:%2C|,)(-?\d+\.\d+)/i,
  ];
  for (const re of fallbackPatterns) {
    const m = text.match(re);
    if (m) {
      const coords = toCleanCoords(Number(m[1]), Number(m[2]));
      if (coords) return coords;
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

function extractPreviewPlaceUrl(html: string): string | null {
  const m = html.match(/href="(\/maps\/preview\/place\?[^"]+)"/i);
  if (!m?.[1]) return null;
  const decoded = m[1].replace(/&amp;/g, '&');
  return `https://www.google.com${decoded}`;
}

function parsePreviewPlacePayload(raw: string): {
  coords: { lat: number; lng: number } | null;
  placeName?: string;
} {
  const cleaned = raw.replace(/^\)\]\}'\s*/, '');
  try {
    const data = JSON.parse(cleaned) as unknown[];
    const placeNode = Array.isArray(data?.[6]) ? (data[6] as unknown[]) : null;
    const placeName = typeof placeNode?.[11] === 'string' ? placeNode[11].trim() : undefined;

    // Primary: data[6][9] = [null, null, lat, lng]
    const primaryNode = Array.isArray(placeNode?.[9]) ? (placeNode[9] as unknown[]) : null;
    if (primaryNode && typeof primaryNode[2] === 'number' && typeof primaryNode[3] === 'number') {
      const coords = toCleanCoords(primaryNode[2], primaryNode[3]);
      if (coords) return { coords, placeName };
    }

    // Secondary: data[4][0] = [distance, lng, lat]
    const viewportNode = Array.isArray(data?.[4]) ? (data[4] as unknown[]) : null;
    const cam = Array.isArray(viewportNode?.[0]) ? (viewportNode[0] as unknown[]) : null;
    if (cam && typeof cam[2] === 'number' && typeof cam[1] === 'number') {
      const coords = toCleanCoords(cam[2], cam[1]);
      if (coords) return { coords, placeName };
    }

    return { coords: null, placeName };
  } catch {
    const m = cleaned.match(/\[null,null,(-?\d+\.\d+),(-?\d+\.\d+)\]/);
    if (m) {
      return { coords: toCleanCoords(Number(m[1]), Number(m[2])) };
    }
    return { coords: null };
  }
}

async function fetchGooglePage(url: string): Promise<Response> {
  return fetch(url, {
    method: 'GET',
    redirect: 'follow',
    headers: {
      'User-Agent': BROWSER_UA,
      Accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9,id;q=0.8',
      Cookie: CONSENT_COOKIE,
    },
  });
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
    let upstream = await fetchGooglePage(target.toString());
    let finalUrl = upstream.url || target.toString();

    // Unwrap EU consent interstitial if Google redirected there
    if (finalUrl.includes('consent.google.com')) {
      try {
        const consentUrl = new URL(finalUrl);
        const cont = consentUrl.searchParams.get('continue');
        if (cont && isAllowedMapsUrl(cont)) {
          upstream = await fetchGooglePage(cont);
          finalUrl = upstream.url || cont;
        }
      } catch {
        // continue with existing response
      }
    }

    let coords = extractFromText(finalUrl);
    let placeName = extractPlaceName(finalUrl);

    if (!coords) {
      const html = (await upstream.text()).slice(0, 120000);

      // 1. Follow preloaded /maps/preview/place?... JSON endpoint (most reliable for modern share links)
      const previewUrl = extractPreviewPlaceUrl(html);
      if (previewUrl) {
        try {
          const previewRes = await fetchGooglePage(previewUrl);
          if (previewRes.ok) {
            const previewText = await previewRes.text();
            const parsedPreview = parsePreviewPlacePayload(previewText);
            if (parsedPreview.coords) coords = parsedPreview.coords;
            if (!placeName && parsedPreview.placeName) placeName = parsedPreview.placeName;
          }
        } catch {
          // fall through to HTML scan
        }
      }

      // 2. Fallback: scan HTML while ignoring US default staticmap placeholder
      if (!coords) {
        coords = extractFromText(html);
      }
    }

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
