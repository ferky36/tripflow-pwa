# Architecture — TripFlow (`tripflow`)

## 1. Gambaran Umum
- **Nama Aplikasi**: TripFlow — Travel Itinerary Planner (`tripflow-pwa`)
- **Tipe**: Offline-First Mobile PWA (React 19 + Vite 8 + TypeScript + Tailwind CSS v4 + Dexie 4)
- **Model Penyimpanan**: 100% client-side offline-first menggunakan IndexedDB (`TripFlowOfflineDB` via Dexie) + `localStorage` untuk preferensi user. Tidak memerlukan backend server untuk operasi inti.
- **Sharing Mechanism**: URL hash terkompresi (`#trip=<lz-string>`) menggunakan `lz-string` untuk ekspor/impor itinerary antar perangkat.
- **PWA & Offline Map**: `vite-plugin-pwa` (Workbox `autoUpdate`) + cache runtime OpenStreetMap tiles (`osm-tiles-cache`, maks 250 tiles / 30 hari) dengan Leaflet.

---

## 2. Tech Stack & Dependencies
- **UI & Build**: React 19.3, React DOM 19.3, Vite 8.4, TypeScript (`~7.1.2`), Tailwind CSS v4 (`@tailwindcss/vite`), Lucide React
- **Local Database**: Dexie `^4.4.7`, `dexie-react-hooks` `^4.4.0`
- **Maps**: Leaflet `^1.9.4`
- **Compression / Sharing**: `lz-string` `^1.5.0`
- **PWA**: `vite-plugin-pwa` `^2.0.0`
- **Linter**: `oxlint` `^1.98.0`

---

## 3. Struktur Direktori
```text
projects/tripflow/
├── public/
│   ├── _headers
│   ├── favicon.svg
│   ├── icons.svg
│   └── pwa-icon.svg
├── src/
│   ├── App.tsx                 # App shell, sticky header, bottom nav (5 tab), sheet orchestration, hash import
│   ├── main.tsx                # React entrypoint
│   ├── index.css / App.css     # Global styles & CSS custom properties
│   ├── context/
│   │   └── AppContext.tsx      # Lang (ID/EN), theme (light/dark), activeTripId, currency/rates, toast, PWA install & notification
│   ├── db/
│   │   └── database.ts         # Dexie schema (6 tables), ensureSeedData(), deleteTripCascade()
│   ├── i18n/
│   │   └── translations.ts     # Bilingual dictionary (ID & EN)
│   ├── types/
│   │   └── models.ts           # Core domain interfaces & SharedTripPayload v1
│   ├── pages/
│   │   ├── TimelinePage.tsx    # Itinerary harian & manajemen aktivitas
│   │   ├── MapPage.tsx         # Peta rute Leaflet + koordinat aktivitas
│   │   ├── BudgetPage.tsx      # Budget tracker, pengeluaran & split bill anggota
│   │   ├── DocsPage.tsx        # Offline ticket vault & packing checklist
│   │   └── GeneratorPage.tsx   # Smart offline itinerary generator
│   ├── components/
│   │   ├── BottomSheet.tsx
│   │   ├── SettingsSheet.tsx
│   │   ├── ShareSheet.tsx
│   │   ├── SplashScreen.tsx
│   │   ├── Toast.tsx
│   │   └── TripSwitcherSheet.tsx
│   └── utils/
│       ├── offlineGenerator.ts # Generator template itinerary offline
│       ├── shareUtils.ts       # Encode/decode & import SharedTripPayload
│       └── splitBill.ts        # Kalkulasi pembagian biaya antar anggota
└── vite.config.ts              # Vite + Tailwind v4 + VitePWA Workbox config
```

---

## 4. Database Schema (`TripFlowOfflineDB` — Dexie v1)

| Table | Primary Key & Indexes | Deskripsi |
| :--- | :--- | :--- |
| `trips` | `++id, name, createdAt` | Daftar perjalanan (destinasi, startDate, daysCount, budgetTarget dalam basis IDR) |
| `activities` | `++id, tripId, dayNumber, sortOrder, [tripId+dayNumber]` | Jadwal aktivitas per hari lengkap dengan lokasi, lat/lng, estimasi biaya, catatan |
| `members` | `++id, tripId` | Anggota perjalanan (nama, warna avatar) untuk split bill |
| `expenses` | `++id, tripId, category, paidByMemberId` | Catatan pengeluaran (basis IDR, pembayar, daftar anggota yang dibagi, status settled) |
| `packingItems` | `++id, tripId, category, done` | Daftar barang bawaan per kategori |
| `documents` | `++id, tripId, category, createdAt` | Vault dokumen/tiket offline (bookingCode, metadata, opsional `fileBlob` binary) |

- **Cascade Delete**: `deleteTripCascade(tripId)` menjalankan transaksi `rw` Dexie untuk menghapus seluruh child records sebelum menghapus trip.
- **Seed Data**: `seedSampleTrip()` hanya dijalankan secara eksplisit saat pengguna memilih *"Coba contoh trip"* pada onboarding; startup default selalu bersih (kosong atau mengikuti pilihan onboarding).

---

## 5. Data Flow & State Boundaries
- **Persistent Domain Data**: IndexedDB (Dexie) direaktifkan ke komponen lewat `useLiveQuery`.
- **UI Preferences**: `AppContext` + `localStorage` (`tripflow_lang`, `tripflow_theme`, `tripflow_active_trip`, `tripflow_currency`, `tripflow_rates`).
- **Base Currency Pattern**: Semua nominal (`budgetTarget`, `estimatedCost`, `amount`) disimpan dalam **IDR base**, lalu dikonversi secara dinamis saat render via `formatMoney()` sesuai kurs aktif (`IDR`, `USD`, `JPY`, `SGD`, `EUR`, `MYR`, `THB`).

---

## 6. Design System & UI Direction
- Project menggunakan **MASTER UI/UX DESIGN SYSTEM** (`.agents/skills/mobile-design-system/SKILL.md`) bersama `human-crafted-ui` untuk pengembangan UI/UX, token semantik, Motion for React, Liquid Glass fallback, dan mobile-first QA.
