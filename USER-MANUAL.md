# Panduan Pengguna (User Manual) — TripFlow PWA

Selamat datang di **TripFlow**, aplikasi perencana perjalanan (*travel itinerary*) dan pencatat patungan (*split bill*) yang bekerja **offline-first** langsung dari browser maupun sebagai aplikasi terinstall (PWA) di Android dan iPhone.

Seluruh data perjalanan Anda disimpan langsung di perangkat Anda, sehingga jadwal, peta, budget, tiket, dan packing list tetap bisa dibuka kapan saja meski tanpa sinyal internet.

---

## Persona Pengguna

- **Solo Traveler:** Menyusun jadwal harian, menandai lokasi wisata dari Google Maps, menyimpan tiket offline, dan memantau pengeluaran pribadi.
- **Koordinator Trip Grup:** Membuat rencana perjalanan cepat dengan Auto Plan, membagikan salinan trip ke teman (Android/iOS), mencatat pengeluaran bersama, dan mengirim rincian split bill ke grup WhatsApp.
- **Peserta Trip:** Menerima link trip dari koordinator, mengecek rute harian, mencentang barang bawaan, dan melihat rincian patungan yang perlu dibayar.

---

## Alur Penggunaan Utama (User Flow)

```mermaid
flowchart TD
    A["Buka TripFlow"] --> B{"Pengguna Baru?"}
    B -- "Ya" --> C["Welcome Screen: Pilih Tujuan / Auto Plan / Mulai Kosong"]
    B -- "Tidak" --> D["Halaman Utama (Jadwal)"]
    C --> D

    D --> E["Jadwal: Susun & Atur Aktivitas Harian"]
    D --> F["Peta: Lihat Rute Jalan Raya & Estimasi Waktu"]
    D --> G["Tombol Tengah (Auto Plan): Buat Trip Baru 2 Langkah"]
    D --> H["Budget: Catat Pengeluaran & Split Bill 3 Mode"]
    D --> I["Dokumen: Checklist Packing & Vault Tiket Offline"]

    E --> J["Share (Kirim / Terima Trip): Sinkron Android & iOS"]
    H --> K["Kirim Tagihan Split Bill ke WhatsApp"]
```

---

## 1. Memulai & Menginstall Aplikasi (PWA)

Anda bisa memakai TripFlow langsung dari browser, atau menginstallnya ke layar utama HP agar tampil layar penuh seperti aplikasi native.

### Instalasi di Android (Chrome)
1. Buka link TripFlow di **Google Chrome**.
2. Buka ikon **Pengaturan (⚙)** di pojok kanan atas → tekan tombol **Install** pada kartu **Install Aplikasi (PWA)**, *atau* pilih menu browser `⋮` → **Tambahkan ke Layar Utama (Install App)**.
3. Setelah terinstall, kartu *Install Aplikasi (PWA)* otomatis hilang dari menu Pengaturan.

### Instalasi di iPhone (Safari)
1. Buka link TripFlow di **Safari**.
2. Tekan ikon **Bagikan (kotak panah ke atas)** di bagian bawah layar.
3. Pilih **Tambahkan ke Layar Utama (Add to Home Screen)** → tekan **Tambah**.

---

## 2. Mengelola Trip & Membuat Rencana Otomatis (Auto Plan)

### Berpindah, Mengubah, atau Menghapus Trip
1. Tekan **nama trip aktif** di pojok kiri atas header (misal: `Garut ⌄`).
2. Di panel **Daftar Trip**, Anda dapat:
   - Memilih trip lain untuk dibuka.
   - Menekan **Buat Trip Baru** untuk membuat trip kosong secara manual.
   - Menekan ikon **Edit (✎)** untuk mengubah nama, tujuan, tanggal mulai, durasi, atau target budget.
   - Menekan ikon **Hapus (🗑)** untuk menghapus trip (dilengkapi dialog konfirmasi).

### Menggunakan Auto Plan (Tombol Bulat Tengah)
1. Dari tab mana saja, tekan tombol bulat **Auto Plan (🧭)** yang timbul di tengah navigasi bawah.
2. **Langkah 1 — Atur Rencana:**
   - Pilih salah satu **Destinasi Populer** (Bali, Yogyakarta, Bandung, Garut, Malang, Lombok, Labuan Bajo, Tokyo, Singapura, Seoul, Bangkok) atau ketik **Tujuan Custom**.
   - Atur **Tanggal Mulai**, **Durasi (Hari)**, dan **Jumlah Orang**.
   - Pilih 1 dari 4 **Gaya Liburan**:
     - *Eksplorasi & Kuliner* (3 spot/hari, fokus tempat ikonik & kuliner lokal)
     - *Santai & Healing* (2 spot/hari mulai jam 10:00, ritme tenang)
     - *Hemat / Backpacker* (3 spot/hari, prioritas spot terjangkau)
     - *Keluarga & Anak* (3 spot/hari, jam ramah anak)
   - Tekan **Buat Rencana Otomatis**.
3. **Langkah 2 — Preview & Terapkan:**
   - Tinjau ringkasan jadwal, estimasi budget, dan rincian aktivitas per hari.
   - Anda bisa mengganti **Nama Trip**, menekan **Variasi Lain** untuk urutan rekomendasi berbeda, menghapus aktivitas yang kurang cocok, atau membuka pratinjau **Packing List Otomatis**.
   - Tekan **Terapkan ke Trip Baru**. Trip baru langsung aktif di tab **Jadwal**.

---

## 3. Menyusun Jadwal Harian (`Jadwal`)

### Menambah Aktivitas & Auto-Pin Google Maps
1. Pilih tab hari (`Hari 1`, `Hari 2`, dst.) atau tekan **`+ Hari`** untuk menambah hari baru.
2. Tekan tombol **Tambah Aktivitas**.
3. Isi **Nama Aktivitas**, **Jam**, **Kategori**, dan **Lokasi / Alamat**.
4. **Agar lokasi otomatis muncul di tab Peta:**
   - Tekan **`Cari di Google Maps ↗`** → cari tempat tujuan di Google Maps → tekan **Bagikan / Salin link**.
   - Kembali ke TripFlow → tekan tombol **`Tempel`** pada kolom **Link Google Maps**.
   - Aplikasi otomatis mengekstrak koordinat pin dari link pendek (`maps.app.goo.gl`) maupun link panjang Google Maps.
5. Isi **Estimasi Biaya** dan **Catatan** (opsional) → tekan **Simpan ke Timeline**.

### Mengatur Ulang Urutan & Pindah Hari
- **Tukar Urutan (`↑` / `↓`):** Menukar posisi sekaligus jam antara dua aktivitas yang bersebelahan secara rapi.
- **Pindah Hari (`⇄`):** Membuka panel *Pindah Hari* untuk memindahkan aktivitas ke hari lain (atau ke hari baru). Jika jam yang dipilih bentrok dengan jadwal di hari tujuan, aplikasi memberi peringatan dan opsi mengubah jam langsung.
- **Hapus Aktivitas / Hapus Hari:** Menghapus aktivitas menyediakan tombol **Urungkan (Undo)** beberapa detik setelah dihapus.

---

## 4. Peta Rute & Navigasi (`Peta`)

1. Buka tab **Peta** untuk melihat semua aktivitas yang memiliki pin koordinat.
2. Gunakan filter di atas peta (**Semua Hari**, **Hari 1**, **Hari 2**, dst.):
   - Setiap hari digambar dengan **warna garis terpisah** dan tidak disambungkan antar hari berbeda.
   - Saat online, garis rute **melengkung mengikuti jalan raya nyata** dengan estimasi jarak dan waktu tempuh realistis.
   - Saat offline, peta tetap tampil menggunakan cache dan garis lurus putus-putus sebagai panduan.
3. Tekan **Buka Rute Lengkap di Google Maps** (atau tombol **Maps** pada tiap titik) untuk langsung memulai navigasi *turn-by-turn* di aplikasi Google Maps.

---

## 5. Budget & Split Bill (`Budget`)

### Memantau Budget & Mengelola Anggota
- Bagian atas menampilkan ringkasan **Total Pengeluaran**, **Target Budget** (bisa diedit langsung), **Sisa Budget**, dan **Rata-rata per Orang**.
- Tekan **Kelola Anggota** untuk menambah, mengganti nama, atau menghapus peserta trip.

### Mencatat Pengeluaran & 3 Mode Split Bill
Tekan **Tambah Pengeluaran**, isi judul, kategori, nominal, dan **Dibayar Oleh**, lalu pilih metode pembagian:
1. **Bagi Rata (`Equal`):** Memilih siapa saja yang ikut patungan; sistem otomatis membagi rata.
2. **Per Orang (`Per Person`):** Mengisi nominal bagian masing-masing orang secara manual (dilengkapi indikator sisa selisih hingga pas `Rp 0`).
3. **Per Item (`By Item`):** Cocok untuk struk restoran/belanja bersama:
   - Tambah setiap item makanan/minuman, harga, diskon per-item (opsional), dan pilih siapa yang memesan item tersebut.
   - Tambahkan **Pajak (%)**, **Service (%)**, dan **Diskon Total** — Anda bisa mengubah satuan diskon antara **`Rp`** dan **`%`** dan nilainya otomatis terkonversi tanpa terhapus.

### Rekomendasi Pelunasan & Kirim Tagihan WhatsApp
1. Pindah ke sub-tab **Split Bill** untuk melihat total bayar vs bagian tiap anggota serta daftar **Rekomendasi Pelunasan** (siapa transfer ke siapa).
2. Tekan **Tandai Lunas** setelah transfer selesai (status tersimpan otomatis di perangkat).
3. Tekan **Bagikan Tagihan via WhatsApp** untuk melihat pratinjau pesan rapi dan langsung kirim ke grup WhatsApp.

---

## 6. Packing List & Vault Tiket Offline (`Dokumen`)

### Packing List
- Gunakan **Kartu Quick Add** untuk mengetik barang dan memilih kategorinya (chip kategori otomatis bergeser ke tengah saat diklik).
- Saat daftar masih sedikit, tekan chip **Saran cepat** (misal *+ KTP / Paspor*, *+ Charger & Powerbank*) untuk menambah barang esensial dengan 1 tap.
- Centang barang yang sudah masuk tas — item selesai otomatis turun rapi ke bagian bawah, dan Anda bisa memakai **Reset Centang** untuk trip berikutnya.

### Vault Tiket Offline
- Pindah ke sub-tab **Vault Tiket** → tekan **Upload Tiket** untuk menyimpan e-ticket, boarding pass, atau voucher hotel (termasuk lampiran foto/PDF hingga 10 MB).
- Gunakan **filter kategori** (Penerbangan, Hotel, Transport, Tiket Wisata) dan tombol **Salin** langsung pada kartu untuk menyalin kode booking / PNR saat antre check-in.

---

## 7. Kirim & Terima Trip Lintas HP (Android ↔ iOS)

Tekan ikon **Share** di pojok kanan atas header. Menu dibagi menjadi 2 tab agar jelas peran pengirim dan penerima:

### Perangkat Pengirim — Tab `Kirim Trip`
- **Link Trip (Android ↔ iOS):** Tekan **Bagikan** (langsung ke WhatsApp/Telegram) atau **Salin Link**. Satu link sudah berisi seluruh jadwal, peta, budget, anggota, dan packing list.
- **Salin Ringkasan WhatsApp:** Menyalin teks jadwal harian rapi untuk dibaca di grup chat.
- **Unduh File Backup (.json):** Menyimpan file cadangan penuh ke memori HP.

### Perangkat Penerima — Tab `Terima Trip`
- **Sesama Android:** Cukup **klik langsung** link dari WhatsApp → muncul popup *Impor Itinerary dari Link* → tekan **Simpan ke Aplikasi**.
- **Ke PWA iPhone (iOS):**
  1. **Salin (Copy)** link trip dari WhatsApp di iPhone.
  2. Buka ikon **TripFlow** di Layar Utama iPhone.
  3. Tekan ikon **Share** → pilih tab **Terima Trip** → tekan **Tempel**.
  4. Pastikan pratinjau hijau trip muncul benar → tekan **Impor Trip Sekarang**.
- Anda juga bisa mengimpor cadangan lewat tombol **Atau Impor dari File (.json)**.

---

## 8. Pengaturan & Tarik untuk Muat Ulang

- **Pengaturan (⚙):** Ubah **Bahasa** (*Indonesia / English*) dan **Tampilan Tema** (*Terang / Gelap / Sistem*).
- **Pull-to-Refresh:** Saat berada di bagian paling atas halaman, tarik layar ke bawah untuk menyegarkan tampilan dan memeriksa pembaruan aplikasi secara halus.

---

## 9. Penanganan Kendala Umum (Troubleshooting)

| Kendala | Penyebab Umum | Solusi |
| :--- | :--- | :--- |
| **Pin tidak muncul di Peta** | Aktivitas belum memiliki link Google Maps / koordinat. | Edit aktivitas di tab **Jadwal** → tekan `Cari di Google Maps ↗` → salin link → tekan **Tempel** → simpan. |
| **Garis di Peta lurus putus-putus** | Perangkat sedang offline saat pertama kali membuka rute hari tersebut. | Sambungkan internet sesaat lalu tarik ke bawah (*Pull-to-Refresh*) di tab Peta agar garis rute jalan raya termuat. |
| **Link trip di iPhone terbuka di Safari, bukan PWA** | iOS memisahkan penyimpanan Safari dan aplikasi Layar Utama. | Salin link dari WhatsApp → buka aplikasi **TripFlow** dari Layar Utama → **Share → Terima Trip → Tempel → Impor**. |
| **Pesan "Link trip tidak valid"** | Link terpotong saat disalin dari chat. | Minta pengirim menyalin ulang lewat **Share → Kirim Trip → Salin Link** dan tempel seluruh link-nya. |
| **Perubahan terbaru belum terlihat di PWA** | Cache versi lama masih aktif. | Tarik layar dari atas ke bawah (*Pull-to-Refresh*) saat online, lalu tutup & buka ulang aplikasi sekali. |
