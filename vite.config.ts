import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const ALLOWED_MAPS_HOSTS = new Set([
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
    if (!ALLOWED_MAPS_HOSTS.has(u.hostname.toLowerCase())) return null;
    if (u.hostname === 'goo.gl' && !u.pathname.startsWith('/maps')) return null;
    return u;
  } catch {
    return null;
  }
}

function toCleanCoords(lat: number, lng: number): { lat: number; lng: number } | null {
  if (
    Number.isNaN(lat) ||
    Number.isNaN(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180 ||
    (lat === 0 && lng === 0)
  ) {
    return null;
  }
  // Ignore Google Maps' default US fallback staticmap center
  if (Math.abs(lat - 37.0625) < 0.001 && Math.abs(lng - -95.677068) < 0.001) return null;
  return { lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) };
}

function extractCoordsFromMapsText(text: string): { lat: number; lng: number } | null {
  const patterns = [
    /@(-?\d+\.\d+),(-?\d+\.\d+)/,
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/,
    /[?&](?:q|query|ll)=(-?\d+\.\d+),(-?\d+\.\d+)/,
    /center=(-?\d+\.\d+)(?:%2C|,)(-?\d+\.\d+)/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) {
      const coords = toCleanCoords(Number(m[1]), Number(m[2]));
      if (coords) return coords;
    }
  }
  return null;
}

function extractPreviewPlaceUrl(html: string): string | null {
  const m = html.match(/href="(\/maps\/preview\/place\?[^"]+)"/i);
  if (!m?.[1]) return null;
  return `https://www.google.com${m[1].replace(/&amp;/g, '&')}`;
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

    const primaryNode = Array.isArray(placeNode?.[9]) ? (placeNode[9] as unknown[]) : null;
    if (primaryNode && typeof primaryNode[2] === 'number' && typeof primaryNode[3] === 'number') {
      const coords = toCleanCoords(primaryNode[2], primaryNode[3]);
      if (coords) return { coords, placeName };
    }

    const viewportNode = Array.isArray(data?.[4]) ? (data[4] as unknown[]) : null;
    const cam = Array.isArray(viewportNode?.[0]) ? (viewportNode[0] as unknown[]) : null;
    if (cam && typeof cam[2] === 'number' && typeof cam[1] === 'number') {
      const coords = toCleanCoords(cam[2], cam[1]);
      if (coords) return { coords, placeName };
    }

    return { coords: null, placeName };
  } catch {
    const m = cleaned.match(/\[null,null,(-?\d+\.\d+),(-?\d+\.\d+)\]/);
    if (m) return { coords: toCleanCoords(Number(m[1]), Number(m[2])) };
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

function mapsResolverDevPlugin(): Plugin {
  return {
    name: 'tripflow-maps-resolver-dev',
    configureServer(server) {
      server.middlewares.use('/api/resolve-maps', async (req, res) => {
        try {
          const parsedReq = new URL(req.url ?? '', 'http://localhost');
          const rawTarget = parsedReq.searchParams.get('url')?.trim() ?? '';
          const target = isAllowedMapsUrl(rawTarget);
          if (!target) {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: 'Invalid Google Maps URL' }));
            return;
          }

          let upstream = await fetchGooglePage(target.toString());
          let finalUrl = upstream.url || target.toString();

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

          let coords = extractCoordsFromMapsText(finalUrl);
          const placeMatch = finalUrl.match(/\/maps\/place\/([^/@?]+)/i);
          let placeName: string | undefined;
          if (placeMatch?.[1]) {
            try {
              placeName = decodeURIComponent(placeMatch[1].replace(/\+/g, ' ')).trim();
            } catch {
              placeName = placeMatch[1].replace(/\+/g, ' ').trim();
            }
          }

          if (!coords) {
            const html = (await upstream.text()).slice(0, 120000);
            const previewUrl = extractPreviewPlaceUrl(html);
            if (previewUrl) {
              try {
                const previewRes = await fetchGooglePage(previewUrl);
                if (previewRes.ok) {
                  const parsedPreview = parsePreviewPlacePayload(await previewRes.text());
                  if (parsedPreview.coords) coords = parsedPreview.coords;
                  if (!placeName && parsedPreview.placeName) placeName = parsedPreview.placeName;
                }
              } catch {
                // fall through to HTML scan
              }
            }
            if (!coords) {
              coords = extractCoordsFromMapsText(html);
            }
          }

          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              resolvedUrl: finalUrl,
              placeName,
              lat: coords?.lat ?? null,
              lng: coords?.lng ?? null,
            })
          );
        } catch {
          res.statusCode = 502;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Failed to resolve Google Maps link' }));
        }
      });

      const localShortStore = new Map<string, string>();
      const allowedShortenerHosts = new Set([
        'da.gd',
        'is.gd',
        'v.gd',
        'tinyurl.com',
        'www.tinyurl.com',
      ]);

      server.middlewares.use('/api/shorten', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        try {
          if (req.method === 'POST') {
            const chunks: Buffer[] = [];
            for await (const chunk of req) {
              chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
            }
            const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { url?: string };
            const rawUrl = body.url?.trim() ?? '';
            const target = new URL(rawUrl);
            if (
              (target.protocol !== 'https:' && target.protocol !== 'http:') ||
              (!target.hash.startsWith('#t=') && !target.hash.startsWith('#trip='))
            ) {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: 'Invalid TripFlow share URL' }));
              return;
            }

            // Ad-free shortener chain (da.gd -> is.gd -> v.gd); fallback to local #s= store in dev
            const encoded = encodeURIComponent(target.toString());
            const providers = [
              { url: `https://da.gd/s?url=${encoded}`, prefix: 'https://da.gd/' },
              { url: `https://is.gd/create.php?format=simple&url=${encoded}`, prefix: 'https://is.gd/' },
              { url: `https://v.gd/create.php?format=simple&url=${encoded}`, prefix: 'https://v.gd/' },
            ];
            let shortUrl: string | null = null;
            for (const provider of providers) {
              try {
                const r = await fetch(provider.url, { headers: { Accept: 'text/plain' } });
                if (r.ok) {
                  const txt = (await r.text()).trim();
                  if (txt.startsWith(provider.prefix)) {
                    shortUrl = txt;
                    break;
                  }
                }
              } catch {
                // try next
              }
            }
            if (!shortUrl) {
              const id = Math.random().toString(36).slice(2, 9);
              localShortStore.set(id, target.hash);
              shortUrl = `${target.origin}${target.pathname}#s=${id}`;
            }
            res.statusCode = 200;
            res.end(JSON.stringify({ shortUrl }));
            return;
          }

          const parsedReq = new URL(req.url ?? '', 'http://localhost');
          const id = parsedReq.searchParams.get('id')?.trim();
          if (id) {
            const hash = localShortStore.get(id);
            if (!hash) {
              res.statusCode = 404;
              res.end(JSON.stringify({ error: 'Short link not found' }));
              return;
            }
            res.statusCode = 200;
            res.end(JSON.stringify({ hash }));
            return;
          }

          const rawResolve = parsedReq.searchParams.get('resolve')?.trim() ?? '';
          const target = new URL(rawResolve);
          if (!allowedShortenerHosts.has(target.hostname.toLowerCase())) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'Unsupported short link host' }));
            return;
          }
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
            if (nextUrl.includes('#t=') || nextUrl.includes('#trip=') || nextUrl.includes('#s=')) {
              res.statusCode = 200;
              res.end(JSON.stringify({ resolvedUrl: nextUrl }));
              return;
            }
            const nextHost = new URL(nextUrl).hostname.toLowerCase();
            if (!allowedShortenerHosts.has(nextHost)) break;
            currentUrl = nextUrl;
          }
          res.statusCode = 404;
          res.end(JSON.stringify({ error: 'Not a valid TripFlow short link' }));
        } catch {
          res.statusCode = 502;
          res.end(JSON.stringify({ error: 'Shortener error' }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [
    mapsResolverDevPlugin(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['pwa-icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png'],
      manifest: {
        name: 'TripFlow — Travel Itinerary Planner',
        short_name: 'TripFlow',
        description: 'Offline-first mobile PWA itinerary planner with timeline, map, budget, split bill, offline ticket vault, and smart offline generator.',
        theme_color: '#0D9488',
        background_color: '#0F172A',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
          {
            src: '/pwa-icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/([a-c]\.)?tile\.openstreetmap\.org\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'osm-tiles-cache',
              expiration: {
                maxEntries: 250,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
    }),
  ],
});
