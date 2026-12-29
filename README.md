# TripFlow — Offline-First Travel Itinerary & Split Bill PWA

**TripFlow** adalah aplikasi PWA *mobile-first* dan *offline-first* (IndexedDB via Dexie) untuk merencanakan perjalanan solo maupun grup tanpa ketergantungan backend/API key berbayar.

### Fitur Utama
- **Welcome Onboarding & Center Auto Plan (2-Step BottomSheet):** Generator itinerary cerdas (11 destinasi populer + custom, 4 gaya liburan adaptif, variasi rute, preview packing list otomatis).
- **Timeline Jadwal Harian:** Full CRUD aktivitas & hari, tukar urutan/jam (`↑`/`↓`), pindah hari dengan deteksi bentrok jam, serta auto-pin dari link Google Maps (`maps.app.goo.gl`).
- **Peta Rute Jalan Raya (Leaflet + OSM + OSRM):** Garis rute melengkung mengikuti jalan raya nyata per hari (warna terpisah, nol garis lintas hari), estimasi jarak & durasi terkalibrasi, fallback offline halus, dan 1-tap buka rute di Google Maps.
- **Budget Bento Grid & Smart Split Bill 3 Mode:** Bagi Rata (*Equal*), Per Orang (*Per Person*), dan Per Item (*By Item* dengan diskon per-item & diskon total auto-konversi `Rp ↔ %`, pajak, service, status Lunas persisten, dan pratinjau tagihan WhatsApp).
- **Packing List & Vault Tiket Offline:** Kategori auto-center, saran cepat 1-tap, penyimpanan foto/PDF tiket offline di IndexedDB, filter kategori dokumen, dan 1-tap salin kode PNR.
- **Kirim & Terima Trip Lintas Perangkat (Android ↔ iOS):** Alur *Send / Receive* berbasis Share Link terkompresi (`lz-string`), Native Share, impor langsung dari clipboard untuk PWA iOS, dan backup/restore `.json`.
- **Native Mobile UX:** Design System Light/Dark/System, 60fps Motion for React, drag-to-dismiss BottomSheet, LIFO back stack, safe-area notch guard, iOS anti-zoom, dan Pull-to-Refresh.

---

## 1. Prasyarat & Setup Lokal

- **Runtime:** Node.js `>= 20` & npm `>= 10`.
- **Environment Variables:** **Tidak memerlukan `.env` atau API key eksternal** (100% client-side IndexedDB + Cloudflare Pages Function `/api/resolve-maps` untuk mengekstrak koordinat link pendek `maps.app.goo.gl`).

```bash
cd projects/tripflow
npm install
npm run dev -- --port 5184
```

### Perintah Verifikasi
```bash
npm test         # Unit tests (Vitest — 6 suites, 31 tests)
npm run lint     # Static analysis (Oxlint)
npm run build    # Typecheck (tsc -b) + Vite production build + PWA Service Worker
npm run preview  # Preview production build lokal
```

---

## 2. Panduan Deploy (Cloudflare Pages + Pages Functions)

Aplikasi dilengkapi Cloudflare Pages Functions yang otomatis aktif saat di-deploy ke **Cloudflare Pages** (`*.pages.dev`):
- [`functions/api/resolve-maps.ts`](functions/api/resolve-maps.ts) (`/api/resolve-maps`) — mengekstrak koordinat link pendek `maps.app.goo.gl`.
- [`functions/api/shorten.ts`](functions/api/shorten.ts) (`/api/shorten`) & [`functions/s/[id].ts`](functions/s/%5Bid%5D.ts) (`/s/:id`) — link shortener mandiri berbasis **Cloudflare KV (`TRIP_SHARES`)** dengan TTL 30 hari (otomatis fallback ke link kompak `#t=...` bila KV belum di-bind atau offline).

### Metode A — Dashboard Git CI/CD (Cloudflare Pages — Direkomendasikan)
1. Buka **Cloudflare Dashboard → Workers & Pages → Create → pilih tab Pages → Import an existing Git repository** *(atau akses langsung `https://dash.cloudflare.com/?to=/:account/pages/new/provider/github`)*.
2. Pilih repository **`ferky36/tripflow-pwa`** dan isi form build secara presisi:
   - **Project name:** nama unik untuk `<project-name>.pages.dev` *(misal: `mytripflow` atau `tripflow-id`)*
   - **Production branch:** `main`
   - **Root directory:** `/` *(atau `projects/tripflow` jika deploy dari monorepo)*
   - **Framework preset:** `Vite`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
   - **Environment variables:** *(kosong — tidak diperlukan)*
3. **Aktifkan Link Shortener Mandiri (Cloudflare KV — Gratis):**
   - Buka **Cloudflare Dashboard → Storage & Databases → KV → Create a namespace** dengan nama `TRIP_SHARES`.
   - Buka project Pages TripFlow → **Settings → Bindings → Add → KV namespace**:
     - **Variable name:** `TRIP_SHARES` *(harus persis huruf besar)*
     - **KV namespace:** pilih `TRIP_SHARES` (pasang di *Production* & *Preview*)
   - Lakukan **Retry deployment** (atau push commit baru) agar binding KV aktif. Setelah itu link share otomatis menjadi `https://<domain-anda>/s/<7-karakter>`.
4. Klik **Save and Deploy**. Setiap `git push` ke `main` akan otomatis men-trigger build baru.

### Metode B — Direct Terminal CLI (Cloudflare Pages)
```bash
cd projects/tripflow
npm run build
npx wrangler pages deploy dist --project-name=mytripflow --branch=main
```

---

## 3. Dokumentasi Terintegrasi
- Panduan Pengguna Akhir (User Manual & Troubleshooting): [`USER-MANUAL.md`](USER-MANUAL.md)
- Arsitektur & Schema IndexedDB: [`.ai/ARCHITECTURE.md`](.ai/ARCHITECTURE.md)
- Status Fitur & Quality Gates: [`.ai/STATE.md`](.ai/STATE.md)
- Kisi-kisi Fitur (Living Feature Map): [`.ai/APP-MAP.md`](.ai/APP-MAP.md)
- Dedicated AI Agent Squad: [`.ai/agents/`](.ai/agents/)
