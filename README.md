# TripFlow — Offline-First Travel Itinerary & Split Bill PWA

**TripFlow** adalah aplikasi PWA *mobile-first* dan *offline-first* (IndexedDB via Dexie) untuk merencanakan perjalanan solo maupun grup: **Welcome Onboarding**, **Timeline Jadwal Harian**, **Peta Rute & Google Maps Directions**, **Budget Bento Grid & Smart Split Bill 3 Mode (Bagi Rata, Per Orang, Per Item + Pajak/Service/Diskon Dinamis Rp/%)**, **Offline Ticket Vault & Packing List**, **Smart Offline Auto Plan**, dan **Serverless Share Link (`lz-string`)**.

---

## 1. Prasyarat & Setup Lokal

- **Runtime**: Node.js `>= 20` & npm `>= 10`.
- **Environment Variables**: Tidak memerlukan `.env` atau API key eksternal (100% client-side IndexedDB + endpoint serverless `/api/resolve-maps` bebas API key untuk mengekstrak pin dari link pendek `maps.app.goo.gl`).

```bash
cd projects/tripflow
npm install
npm run dev -- --port 5184
```

### Perintah Verifikasi
```bash
npm test         # Unit tests (Vitest)
npm run lint     # Static analysis (Oxlint)
npm run build    # Typecheck (tsc -b) + Vite production build + PWA Service Worker
npm run preview  # Preview production build lokal
```

---

## 2. Panduan Deploy (Web / PWA + Cloudflare Pages Functions)

Aplikasi dilengkapi Cloudflare Pages Function [`functions/api/resolve-maps.ts`](functions/api/resolve-maps.ts) yang otomatis aktif pada rute `/api/resolve-maps` saat di-deploy ke Cloudflare Pages.

### Metode A — Dashboard Git CI/CD (Cloudflare Pages)
1. Masuk ke **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
2. Pilih repository `tripflow-pwa` dan isi field build secara presisi:
   - **Production branch**: `main`
   - **Root directory**: `/` *(atau `projects/tripflow` jika deploy dari monorepo)*
   - **Framework preset**: `Vite`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
   - **Environment variables**: *(kosong — tidak diperlukan)*
3. Klik **Save and Deploy**.

### Metode B — Direct Terminal CLI (Cloudflare Pages)
```bash
cd projects/tripflow
npm run build
npx wrangler pages deploy dist --project-name=tripflow-pwa --branch=main
```

---

## 3. Dokumentasi Terintegrasi
- Arsitektur & Schema IndexedDB: [`.ai/ARCHITECTURE.md`](.ai/ARCHITECTURE.md)
- Status Fitur & Quality Gates: [`.ai/STATE.md`](.ai/STATE.md)
- Kisi-kisi Fitur (Living Feature Map): [`.ai/APP-MAP.md`](.ai/APP-MAP.md)
- Dedicated AI Agent Squad: [`.ai/agents/`](.ai/agents/)
