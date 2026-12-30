# Project State — TripFlow (`tripflow`)

- **Status**: ✅ Phase 1–4 Verified & Production-Ready (Master UI/UX Design System + Full CRUD + Smart Split Bill + Maps Auto-Pin)
- **Repository**: `https://github.com/ferky36/tripflow-pwa.git`
- **Local Path**: `projects/tripflow/`
- **Knowledge Freshness**: `fresh` (Last synced: 2026-12-28)
- **Suggested Dev Port**: `5184` (default Vite `5173` bila dijalankan tanpa flag `--port`)

---

## Fitur Existing (Terdeteksi dari Source)
1. **App Shell & Navigation (`src/App.tsx`)**:
   - Sticky top header dengan Trip Switcher, status offline badge, tombol Share, dan tombol Settings.
   - 5-tab Bottom Navigation: `timeline`, `map`, `budget`, `docs`, `generator`.
   - SplashScreen pembuka + Global Toast.
   - Auto-import shared itinerary dari URL hash (`#trip=...`).
2. **Timeline / Itinerary (`src/pages/TimelinePage.tsx`)**:
   - Pengelolaan aktivitas harian per trip tersimpan di Dexie `activities`.
3. **Interactive Map (`src/pages/MapPage.tsx`)**:
   - Visualisasi lokasi aktivitas berbasis Leaflet + OpenStreetMap tile caching offline.
4. **Budget & Split Bill (`src/pages/BudgetPage.tsx`, `src/utils/splitBill.ts`)**:
   - Pelacakan anggaran vs pengeluaran aktual, multi-currency display, dan perhitungan split bill antar anggota.
5. **Docs Vault & Packing List (`src/pages/DocsPage.tsx`)**:
   - Penyimpanan tiket/dokumen offline (`TravelDocument` termasuk `Blob`) dan checklist packing.
6. **Smart Offline Generator (`src/pages/GeneratorPage.tsx`, `src/utils/offlineGenerator.ts`)**:
   - Generator itinerary otomatis tanpa koneksi internet.
7. **Global Sheets & Settings**:
   - `TripSwitcherSheet.tsx` (kelola & pindah trip), `ShareSheet.tsx` (share URL terkompresi `lz-string`), `SettingsSheet.tsx` (bahasa ID/EN, Light/Dark theme, kurs mata uang, install PWA, test notification).

---

## Commands
- Install dependencies: `cd projects/tripflow && npm install`
- Dev server: `cd projects/tripflow && npm run dev -- --port 5184`
- Linter: `cd projects/tripflow && npm run lint`
- Build & Typecheck: `cd projects/tripflow && npm run build`

---

## Dedicated AI Agent Squad
Generated di `projects/tripflow/.ai/agents/` & `projects/tripflow/.codex/agents/`:
- `tripflow-brainstorm-product`
- `tripflow-frontend-engineer` (terhubung ke skill `mobile-design-system` + `human-crafted-ui`)
- `tripflow-bug-fixer`
- `tripflow-qa-tester`
- `tripflow-doc-writer`

---

## Backlog / Next Initiative
- [x] `npm install` + baseline check (`npm run lint` 0 error / 15 warnings, `npm run build` PASS).
- [x] **Phase 0 Audit & Implementation Plan** disetujui (Style: *Minimalism / Swiss Design* + *Glassmorphism* terbatas + *Bento Grid* Budget).
- [x] **Phase 1 — Design Foundation**: `src/styles/tokens.css` (Light/Dark + Liquid Glass + fallback + shimmer + reduced motion), `src/theme/theme.ts` (`light | dark | system` + dynamic `theme-color` + anti-flash script), `src/motion/presets.ts` (`motion/react` + `LazyMotion` + `MotionConfig reducedMotion="user"`), `src/hooks/useModalBackHandler.ts` (LIFO back stack), `src/platform/safeArea.ts`.
- [x] **Phase 2 — Reusable UI Component Catalog & Unit Tests**: `BottomSheet.tsx` & `Toast.tsx` di-upgrade in-place (`createPortal`, `motion/react`, drag-to-dismiss, `useModalBackHandler`, variant toast); 13 primitives baru di `src/components/ui/` + barrel export; `vitest` terpasang (`theme.test.ts`, `splitBill.test.ts`).
- [x] **Phase 3A — Welcome Onboarding, App Shell & Trip CRUD**: `WelcomeOnboarding.tsx` + `WelcomeMotionGraphic.tsx` (SVG 60fps), `AppHeader.tsx` & `BottomNavigation.tsx` (`.surface-glass` statis, `Compass` icon, `layoutId` active pill), `SplashScreen.tsx` dibersihkan (tanpa `blur-3xl`), `SettingsSheet.tsx` (3-mode Light/Dark/System + buka Welcome), `TripSwitcherSheet.tsx` + `TripFormFields.tsx` (Edit Trip + `ConfirmationDialog` hapus trip).
- [x] **Phase 3B — Timeline & Map Flow**: `TimelinePage.tsx` didekomposisi (`ActivityCard.tsx`, `ActivityFormSheet.tsx`), tambah Hapus Hari (`ConfirmationDialog` + re-index otomatis), tombol Edit & Hapus jelas + Undo via `Snackbar`, input koordinat opsional + preset kota, serta lazy-load `MapPage.tsx` + Leaflet CSS (code-split).
- [x] **Phase 3C — Budget & Split Bill CRUD + Bento Grid**: `SegmentedControl` (`layoutId`), `BudgetSummaryBento.tsx` (Bento Grid + Edit Target Budget), `ExpenseFormSheet.tsx` (Add & Edit Expense + Undo `Snackbar`), `MembersSheet.tsx` (Edit Member + proteksi member terpakai + `ConfirmationDialog`), `SplitBillSection.tsx` (persist status Lunas ke `localStorage`), dan seluruh 4 warning lint `BudgetPage.tsx` teratasi.
- [x] **Phase 3D — Docs Vault, Packing & Generator Polish**: `AnimatedCheckbox.tsx` (`pathLength`), `CopyButton.tsx` (`Copy → Check`), `PackingSection.tsx` (edit inline, filter kategori, reset centang, Undo `Snackbar`), `DocumentFormSheet.tsx` & `DocumentPreviewSheet.tsx` (edit dokumen & ganti file, `ConfirmationDialog`, 0 warning lint), dan `GeneratorPage.tsx` (`Compass` icon, pilih tanggal mulai, hapus item draf).
- [x] **Phase 4 — Final QA & Documentation Sync**: Smart Split Bill 3 Mode (Bagi Rata / Per Orang / Per Item + Diskon Per-Item & Diskon Total auto-konversi `Rp ↔ %` + WhatsApp Bill Preview Modal), `/api/resolve-maps` (Cloudflare Pages Function + Vite dev middleware) untuk auto-pin `maps.app.goo.gl`, iOS PWA Anti-Zoom & Input Focus Guard (0 input `< 16px`), `README.md` production-ready, global `.ai/` synced.
- [x] **Phase 5 — Production Polish & User Docs**: Hybrid OSRM real road polyline + calibrated urban travel duration (`routeMetrics.ts`), Timeline swap & move-day conflict validation (`scheduleUtils.ts`, `MoveDaySheet.tsx`), Docs auto-center categories + quick suggestions + `TicketVaultSection.tsx` (1-tap PNR copy), Center Raised Navbar + 2-Step `AutoPlanSheet.tsx` + 11 curated destinations (`destinationPresets.ts`), reference-counted `scrollLock.ts` + `PullToRefresh.tsx`, production `SettingsSheet.tsx` (auto-hide Install PWA), 2-tab Send/Receive `ShareSheet.tsx` (Android ↔ iOS PWA), `31/31` unit tests passed, `USER-MANUAL.md` & `README.md` finalized.
- [x] **Self-Hosted KV Link Shortener**: Replaced flaky third-party shorteners (`da.gd`/`is.gd`/`v.gd`) with 100% self-hosted Cloudflare Pages Functions (`functions/api/shorten.ts` + `functions/s/[id].ts`) backed by Cloudflare KV (`TRIP_SHARES`, 30-day TTL), producing clean `<origin>/s/<id>` links with automatic `#t=...` offline fallback and matching Vite dev middleware.
- [x] **Clean First-Launch & Opt-In Sample Trip**: Removed forced auto-seeding of `"Bali Escape 2026"` on startup (`seedSampleTrip()` now opt-in only via onboarding), added neutral onboarding flow (*"Mulai kosongan dulu"* vs chosen destination vs *"Coba contoh trip"*), full empty-state shell when 0 trips exist, and allowed deleting the last trip cleanly.
- [x] **Tactile Material Glass Cards & Liquid Glass Overlays**: Added 60fps `.surface-material-card` tokens (zero `backdrop-filter`) for `ActivityCard`, completed-day summary, and map route summary; upgraded static overlays in `ActiveTripHero` (`.surface-glass-hero` / `.surface-glass-hero-dark`) and `MapPage` (`.surface-glass`) with `@supports` and `prefers-reduced-transparency` fallbacks.
- [x] **Origin Departure & Toll/Fuel Cost Estimator (Gemini Search + Offline Fallback)**: Added optional departure city (`origin`) + transport mode (`car` vs `public`) in `AutoPlanSheet` (persisted in `localStorage`), realtime toll/fuel/ticket estimation via Gemini Google Search Grounding in `functions/api/generate-plan.ts`, deterministic offline fallback in `src/utils/originTravelEstimator.ts`, and breakdown rows in `GeneratedPlanPreview.tsx`.
- [x] **Location-Only Photo & Place Search**: Updated `pickPhotoQuery` (`placePhoto.ts`), `ActivityFormSheet` (Cari Foto, Cari Otomatis, manual Google Maps search), `TimelinePage`, and `MapPage` so photo and place lookups strictly use the `location` field instead of activity `title`.
- [x] **Exact Maps Pin Priority & Google Maps Photo Extraction**: Prioritized exact place pin coordinates (`!3d...!4d...`) over viewport camera (`@lat,lng`) in `resolve-maps.ts`, `vite.config.ts`, and `geoUtils.ts`; upgraded `place-photo.ts` to use link-preview UA (`og:image` / `itemprop="image"`) + `CONSENT` cookie fallback so pasted `maps.app.goo.gl` links fetch real place photos instead of staticmap thumbnails.
- [x] **Photo Cache Hardening (KV + Client + PWA)**: Bumped cache key to `photo_v4` / `tripflow_place_photos_v4` including `mapsUrl`, stopped caching `null` results in Cloudflare KV or HTTP `Cache-Control` (`no-store` for misses), and added `&refresh=1` + `cache: 'no-store'` on explicit "Cari Foto" retries.
- [x] **Unbiased Place & Photo Search (Zero `dest` Bias, Zero LLM Hallucination)**: Removed forced `dest` parameter from `find-place`, `placeSearch`, and `place-photo` (`photo_v5`); removed ungrounded LLM coordinate guessing from `find-place.ts` in favor of live Google Maps Grounding + parallel Nominatim/Photon real-map deduplication, and unified Vite dev middleware to delegate directly to `functions/api/find-place.ts`.
