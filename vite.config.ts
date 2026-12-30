import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { onRequestPost as handleGeneratePlan } from './functions/api/generate-plan.ts';
import { onRequestPost as handleScanReceipt } from './functions/api/scan-receipt.ts';
import { onRequestGet as handlePlacePhoto } from './functions/api/place-photo.ts';
import { onRequestGet as handleFindPlace } from './functions/api/find-place.ts';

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
  // Exact place pin (!3d<lat>!4d<lng>) always takes precedence over viewport camera (@lat,lng)
  const exactPinMatches = [...text.matchAll(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/g)];
  for (let i = exactPinMatches.length - 1; i >= 0; i--) {
    const m = exactPinMatches[i];
    const coords = toCleanCoords(Number(m[1]), Number(m[2]));
    if (coords) return coords;
  }

  const patterns = [
    /[?&](?:q|query|ll)=(-?\d+\.\d+),(-?\d+\.\d+)/,
    /@(-?\d+\.\d+),(-?\d+\.\d+)/,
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

function mapsResolverDevPlugin(geminiApiKey?: string, groqApiKey?: string): Plugin {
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

      server.middlewares.use('/api/find-place', async (req, res) => {
        try {
          const fullUrl = `http://localhost${req.url ?? ''}`;
          const webReq = new Request(fullUrl, { method: 'GET' });
          const webRes = await handleFindPlace({
            request: webReq,
            env: { GEMINI_API_KEY: geminiApiKey },
          });
          res.statusCode = webRes.status;
          res.setHeader('Content-Type', 'application/json');
          res.end(await webRes.text());
        } catch {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ places: [], provider: 'none' }));
        }
      });

      server.middlewares.use('/api/generate-plan', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }
        try {
          const chunks: Buffer[] = [];
          for await (const chunk of req) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          }
          const rawBody = Buffer.concat(chunks).toString('utf8');
          const webReq = new Request('http://localhost/api/generate-plan', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: rawBody,
          });
          const webRes = await handleGeneratePlan({
            request: webReq,
            env: {
              GEMINI_API_KEY: geminiApiKey,
              GROQ_API_KEY: groqApiKey,
            },
          });
          res.statusCode = webRes.status;
          res.end(await webRes.text());
        } catch {
          res.statusCode = 200;
          res.end(JSON.stringify({ plan: null, provider: 'none' }));
        }
      });

      server.middlewares.use('/api/scan-receipt', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }
        try {
          const chunks: Buffer[] = [];
          for await (const chunk of req) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          }
          const rawBody = Buffer.concat(chunks).toString('utf8');
          const webReq = new Request('http://localhost/api/scan-receipt', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: rawBody,
          });
          const webRes = await handleScanReceipt({
            request: webReq,
            env: {
              GEMINI_API_KEY: geminiApiKey,
              GROQ_API_KEY: groqApiKey,
            },
          });
          res.statusCode = webRes.status;
          res.end(await webRes.text());
        } catch {
          res.statusCode = 200;
          res.end(JSON.stringify({ receipt: null, provider: 'none' }));
        }
      });

      server.middlewares.use('/api/place-photo', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        try {
          const webReq = new Request(`http://localhost/api/place-photo${req.url ?? ''}`);
          const webRes = await handlePlacePhoto({ request: webReq, env: {} });
          res.statusCode = webRes.status;
          res.end(await webRes.text());
        } catch {
          res.statusCode = 200;
          res.end(JSON.stringify({ photoUrl: null, source: 'none' }));
        }
      });

      const localShortStore = new Map<string, string>();
      const shortIdChars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
      const generateDevShortId = (len = 7) =>
        Array.from({ length: len }, () => shortIdChars[Math.floor(Math.random() * shortIdChars.length)]).join('');

      server.middlewares.use('/s/', (req, res, next) => {
        const id = (req.url ?? '').replace(/^\/+/, '').split(/[?#]/)[0];
        if (/^[A-Za-z0-9]{4,16}$/.test(id)) {
          res.statusCode = 302;
          res.setHeader('Location', `/#s=${encodeURIComponent(id)}`);
          res.end();
          return;
        }
        next();
      });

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

            const id = generateDevShortId(7);
            localShortStore.set(id, target.hash);
            const shortUrl = `${target.origin}/s/${id}`;
            res.statusCode = 200;
            res.end(JSON.stringify({ shortUrl, id, provider: 'kv-dev' }));
            return;
          }

          const parsedReq = new URL(req.url ?? '', 'http://localhost');
          const id = parsedReq.searchParams.get('id')?.trim() ?? '';
          if (!/^[A-Za-z0-9]{4,16}$/.test(id)) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'Invalid short link ID' }));
            return;
          }
          const hash = localShortStore.get(id);
          if (!hash) {
            res.statusCode = 404;
            res.end(JSON.stringify({ error: 'Short link expired or not found' }));
            return;
          }
          res.statusCode = 200;
          res.end(JSON.stringify({ hash }));
        } catch {
          res.statusCode = 502;
          res.end(JSON.stringify({ error: 'Shortener error' }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const geminiApiKey = (env.GEMINI_API_KEY || process.env.GEMINI_API_KEY || '').trim() || undefined;
  const groqApiKey = (env.GROQ_API_KEY || process.env.GROQ_API_KEY || '').trim() || undefined;

  return {
  plugins: [
    mapsResolverDevPlugin(geminiApiKey, groqApiKey),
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
        navigateFallbackDenylist: [/^\/api\//, /^\/s\//],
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
          {
            urlPattern: /^https:\/\/(upload\.wikimedia\.org|lh[3-6]\.googleusercontent\.com)\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'place-photos-cache',
              expiration: {
                maxEntries: 150,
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
};
});
