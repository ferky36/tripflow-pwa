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
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (!Number.isNaN(lat) && !Number.isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        return { lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) };
      }
    }
  }
  return null;
}

function mapsResolverDevPlugin(): Plugin {
  return {
    name: 'tripflow-maps-resolver-dev',
    configureServer(server) {
      server.middlewares.use('/api/resolve-maps', async (req, res) => {
        try {
          const parsedReq = new URL(req.url ?? '', 'http://localhost');
          const rawTarget = parsedReq.searchParams.get('url')?.trim() ?? '';
          const target = new URL(rawTarget);
          if (
            target.protocol !== 'https:' ||
            !ALLOWED_MAPS_HOSTS.has(target.hostname.toLowerCase()) ||
            (target.hostname === 'goo.gl' && !target.pathname.startsWith('/maps'))
          ) {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: 'Invalid Google Maps URL' }));
            return;
          }

          const upstream = await fetch(target.toString(), {
            method: 'GET',
            redirect: 'follow',
            headers: {
              'User-Agent': 'Mozilla/5.0 (compatible; TripFlowBot/1.0)',
              Accept: 'text/html,application/xhtml+xml',
            },
          });

          const finalUrl = upstream.url || target.toString();
          let coords = extractCoordsFromMapsText(finalUrl);
          if (!coords) {
            const html = (await upstream.text()).slice(0, 60000);
            coords = extractCoordsFromMapsText(html);
          }

          const placeMatch = finalUrl.match(/\/maps\/place\/([^/@?]+)/i);
          let placeName: string | undefined;
          if (placeMatch?.[1]) {
            try {
              placeName = decodeURIComponent(placeMatch[1].replace(/\+/g, ' ')).trim();
            } catch {
              placeName = placeMatch[1].replace(/\+/g, ' ').trim();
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
      includeAssets: ['pwa-icon.svg'],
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
            src: '/pwa-icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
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
