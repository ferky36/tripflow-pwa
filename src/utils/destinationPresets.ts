import type { ActivityCategory } from '../types/models';

export type SpotTag = 'iconic' | 'culinary' | 'healing' | 'budget' | 'family';

export interface SpotPreset {
  title: string;
  category: ActivityCategory;
  location: string;
  lat: number;
  lng: number;
  baseCost: number;
  notes: string;
  tags: SpotTag[];
}

export const POPULAR_DESTINATIONS = [
  'Bali',
  'Yogyakarta',
  'Bandung',
  'Garut',
  'Malang',
  'Lombok',
  'Labuan Bajo',
  'Tokyo',
  'Singapura',
  'Seoul',
  'Bangkok',
] as const;

export const INTERNATIONAL_DESTINATIONS = new Set(['tokyo', 'singapura', 'seoul', 'bangkok']);
export const NATURE_BEACH_DESTINATIONS = new Set(['bali', 'lombok', 'labuan bajo', 'garut', 'malang']);

export const DESTINATION_PRESETS: Record<string, SpotPreset[]> = {
  bali: [
    { title: 'Tegalalang Rice Terrace', category: 'Wisata', location: 'Tegalalang, Gianyar', lat: -8.4312, lng: 115.2793, baseCost: 120000, notes: 'Datang pagi untuk suasana sejuk dan cahaya terbaik.', tags: ['iconic', 'healing', 'budget'] },
    { title: 'Bebek Tepi Sawah Ubud', category: 'Kuliner', location: 'Jl. Raya Goa Gajah, Ubud', lat: -8.5236, lng: 115.2768, baseCost: 180000, notes: 'Menu favorit bebek goreng crispy di tepi sawah.', tags: ['culinary', 'family', 'healing'] },
    { title: 'Pura Uluwatu & Tari Kecak', category: 'Wisata', location: 'Pecatu, Badung', lat: -8.8291, lng: 115.0849, baseCost: 200000, notes: 'Datang jam 16:00 untuk tiket Tari Kecak saat sunset.', tags: ['iconic', 'family'] },
    { title: 'Seafood Jimbaran Sunset', category: 'Kuliner', location: 'Pantai Jimbaran, Badung', lat: -8.7745, lng: 115.1669, baseCost: 240000, notes: 'Makan malam seafood bakar di pinggir pantai.', tags: ['culinary', 'healing', 'family'] },
    { title: 'Pantai Sanur & Jalur Sepeda', category: 'Wisata', location: 'Sanur, Denpasar', lat: -8.6905, lng: 115.2634, baseCost: 60000, notes: 'Ombak tenang, cocok untuk jalan santai atau keluarga.', tags: ['healing', 'budget', 'family'] },
    { title: 'Campuhan Ridge Walk', category: 'Wisata', location: 'Ubud, Gianyar', lat: -8.5034, lng: 115.2546, baseCost: 0, notes: 'Trekking ringan gratis dengan pemandangan lembah hijau.', tags: ['healing', 'budget', 'iconic'] },
    { title: 'Warung Mak Beng Sanur', category: 'Kuliner', location: 'Jl. Hang Tuah, Sanur', lat: -8.6744, lng: 115.2633, baseCost: 85000, notes: 'Sup kepala ikan legendaris Bali sejak 1941.', tags: ['culinary', 'budget'] },
    { title: 'Bali Safari & Marine Park', category: 'Wisata', location: 'Gianyar, Bali', lat: -8.5795, lng: 115.3468, baseCost: 260000, notes: 'Destinasi edukatif favorit bersama anak-anak.', tags: ['family', 'iconic'] },
    { title: 'Pasar Seni Sukawati & Oleh-oleh', category: 'Belanja', location: 'Sukawati, Gianyar', lat: -8.5964, lng: 115.2836, baseCost: 150000, notes: 'Cari kerajinan lokal dan kain pantai dengan harga miring.', tags: ['budget', 'iconic'] },
  ],
  yogyakarta: [
    { title: 'Malioboro & Pasar Beringharjo', category: 'Belanja', location: 'Jl. Malioboro, Yogyakarta', lat: -7.7926, lng: 110.3658, baseCost: 120000, notes: 'Jalan santai cari batik dan jajanan tradisional.', tags: ['iconic', 'budget', 'family'] },
    { title: 'Gudeg Yu Djum Wijilan', category: 'Kuliner', location: 'Wijilan, Kraton', lat: -7.8047, lng: 110.3669, baseCost: 65000, notes: 'Kuliner gudeg manis gurih ikonik khas Jogja.', tags: ['culinary', 'budget', 'family'] },
    { title: 'Candi Prambanan', category: 'Wisata', location: 'Sleman, DIY', lat: -7.752, lng: 110.4915, baseCost: 95000, notes: 'Sore hari sangat fotogenik dan tidak terlalu terik.', tags: ['iconic', 'family'] },
    { title: 'Taman Sari & Keraton Yogyakarta', category: 'Wisata', location: 'Kraton, Yogyakarta', lat: -7.81, lng: 110.3593, baseCost: 50000, notes: 'Eksplorasi arsitektur bersejarah kesultanan.', tags: ['iconic', 'budget', 'family'] },
    { title: 'Kopi Klotok Kaliurang', category: 'Kuliner', location: 'Pakem, Sleman', lat: -7.6596, lng: 110.4227, baseCost: 70000, notes: 'Wajib coba pisang goreng hangat di pinggir sawah.', tags: ['culinary', 'healing', 'budget'] },
    { title: 'Hutan Pinus Mangunan', category: 'Wisata', location: 'Dlingo, Bantul', lat: -7.9269, lng: 110.4317, baseCost: 35000, notes: 'Udara sejuk dengan pemandangan perbukitan Imogiri.', tags: ['healing', 'budget', 'family'] },
    { title: 'Sate Klathak Pak Pong', category: 'Kuliner', location: 'Pleret, Bantul', lat: -7.8712, lng: 110.3887, baseCost: 85000, notes: 'Sate kambing tusuk jeruji besi khas Bantul.', tags: ['culinary', 'iconic'] },
    { title: 'HeHa Sky View Sunset', category: 'Wisata', location: 'Patuk, Gunungkidul', lat: -7.8495, lng: 110.4783, baseCost: 90000, notes: 'Panorama kota Yogyakarta dari perbukitan saat senja.', tags: ['healing', 'family'] },
  ],
  bandung: [
    { title: 'Braga Heritage Walk & Kopi', category: 'Kuliner', location: 'Jl. Braga, Bandung', lat: -6.9178, lng: 107.6095, baseCost: 95000, notes: 'Jalan santai di kawasan arsitektur klasik & kafe.', tags: ['iconic', 'culinary', 'budget'] },
    { title: 'Orchid Forest Cikole', category: 'Wisata', location: 'Lembang, Bandung Barat', lat: -6.7805, lng: 107.6375, baseCost: 130000, notes: 'Hutan pinus sejuk dengan jembatan gantung cantik.', tags: ['healing', 'family', 'iconic'] },
    { title: 'Kawah Putih Ciwidey', category: 'Wisata', location: 'Rancabali, Bandung', lat: -7.1662, lng: 107.4021, baseCost: 120000, notes: 'Bawa jaket tipis; datang pagi sebelum berkabut tebal.', tags: ['iconic', 'healing'] },
    { title: 'Batagor Kingsley & Kuliner Kota', category: 'Kuliner', location: 'Jl. Veteran, Bandung', lat: -6.9212, lng: 107.6143, baseCost: 85000, notes: 'Batagor legendaris cocok juga untuk oleh-oleh.', tags: ['culinary', 'iconic', 'family'] },
    { title: 'Farmhouse Susu Lembang', category: 'Wisata', location: 'Lembang, Bandung Barat', lat: -6.8329, lng: 107.6056, baseCost: 75000, notes: 'Ramah anak dengan mini zoo dan susu segar gratis.', tags: ['family', 'budget'] },
    { title: 'Dago Dream Park & Kafe Bukit', category: 'Wisata', location: 'Dago Giri, Bandung', lat: -6.8485, lng: 107.6261, baseCost: 110000, notes: 'Suasana sejuk di perbukitan Bandung utara.', tags: ['healing', 'family'] },
    { title: 'Sudirman Street Night Culinary', category: 'Kuliner', location: 'Jl. Jend. Sudirman, Bandung', lat: -6.9199, lng: 107.5968, baseCost: 90000, notes: 'Beragam street food populer dalam satu koridor.', tags: ['culinary', 'budget'] },
    { title: 'Gedung Sate & Taman Gasibu', category: 'Wisata', location: 'Citarum, Bandung', lat: -6.9025, lng: 107.6188, baseCost: 25000, notes: 'Ikon kota Bandung yang cocok untuk foto pagi.', tags: ['iconic', 'budget', 'family'] },
  ],
  garut: [
    { title: 'Pemandian Air Panas Cipanas', category: 'Wisata', location: 'Cipanas, Tarogong Kaler', lat: -7.1772, lng: 107.8781, baseCost: 80000, notes: 'Berendam air belerang alami di kaki Gunung Guntur.', tags: ['healing', 'family', 'iconic'] },
    { title: 'Garland Barnville', category: 'Kuliner', location: 'Karangpawitan, Garut', lat: -7.2245, lng: 107.9438, baseCost: 110000, notes: 'Kafe bernuansa pedesaan dengan panorama pegunungan.', tags: ['healing', 'culinary', 'family'] },
    { title: 'Situ Bagendit', category: 'Wisata', location: 'Banyuresmi, Garut', lat: -7.1597, lng: 107.9431, baseCost: 45000, notes: 'Danau wisata ramah keluarga dengan jalur pejalan kaki.', tags: ['family', 'budget', 'healing'] },
    { title: 'Candi Cangkuang & Kampung Pulo', category: 'Wisata', location: 'Leles, Garut', lat: -7.1021, lng: 107.9193, baseCost: 50000, notes: 'Menyeberang rakit bambu ke situs sejarah di tengah danau.', tags: ['iconic', 'budget', 'family'] },
    { title: 'Sate Maranggi & Bakso Aci Garut', category: 'Kuliner', location: 'Garut Kota', lat: -7.2161, lng: 107.9037, baseCost: 70000, notes: 'Cicipi kuliner khas Garut yang hangat dan gurih.', tags: ['culinary', 'budget', 'iconic'] },
    { title: 'Kawah Kamojang / Darajat Pass', category: 'Wisata', location: 'Pasirwangi, Garut', lat: -7.2233, lng: 107.7347, baseCost: 90000, notes: 'Pemandangan kawah pegunungan dan udara dingin menyegarkan.', tags: ['healing', 'iconic'] },
    { title: 'Sentra Dodol Picnic & Kulit Sukaregang', category: 'Belanja', location: 'Sukaregang, Garut', lat: -7.2194, lng: 107.9125, baseCost: 140000, notes: 'Belanja oleh-oleh dodol khas dan kerajinan kulit asli.', tags: ['iconic', 'budget'] },
  ],
  malang: [
    { title: 'Jatim Park 2 & Batu Secret Zoo', category: 'Wisata', location: 'Kota Batu, Malang', lat: -7.8889, lng: 112.5296, baseCost: 170000, notes: 'Kebun binatang modern favorit liburan keluarga.', tags: ['family', 'iconic'] },
    { title: 'Bakso President Malang', category: 'Kuliner', location: 'Jl. Batanghari, Malang', lat: -7.9631, lng: 112.6368, baseCost: 55000, notes: 'Bakso legendaris tepat di samping rel kereta api.', tags: ['culinary', 'budget', 'iconic'] },
    { title: 'Kampung Warna-Warni Jodipan', category: 'Wisata', location: 'Blimbing, Malang', lat: -7.9834, lng: 112.6378, baseCost: 25000, notes: 'Spot foto ikonik penuh warna di pusat kota.', tags: ['iconic', 'budget'] },
    { title: 'Alun-Alun Batu & Pos Ketan Legenda', category: 'Kuliner', location: 'Alun-Alun Kota Batu', lat: -7.8712, lng: 112.5269, baseCost: 50000, notes: 'Ketan hangat aneka topping di udara dingin Batu.', tags: ['culinary', 'budget', 'family'] },
    { title: 'Coban Rondo & Taman Labirin', category: 'Wisata', location: 'Pujon, Malang', lat: -7.8849, lng: 112.4773, baseCost: 60000, notes: 'Air terjun asri yang mudah dijangkau kendaraan.', tags: ['healing', 'family', 'budget'] },
    { title: 'Museum Angkut Batu', category: 'Wisata', location: 'Kota Batu, Malang', lat: -7.8789, lng: 112.5197, baseCost: 130000, notes: 'Koleksi transportasi klasik dengan zona foto tematik.', tags: ['iconic', 'family'] },
    { title: 'Kafe Sawah Pujon Kidul', category: 'Kuliner', location: 'Pujon Kidul, Malang', lat: -7.8529, lng: 112.4563, baseCost: 85000, notes: 'Santai menikmati kopi dan makan siang di tengah sawah.', tags: ['healing', 'culinary'] },
  ],
  lombok: [
    { title: 'Pantai Kuta Mandalika & Bukit Merese', category: 'Wisata', location: 'Pujut, Lombok Tengah', lat: -8.9125, lng: 116.3183, baseCost: 70000, notes: 'Spot sunset terbaik dengan hamparan bukit hijau.', tags: ['iconic', 'healing', 'budget'] },
    { title: 'Ayam Taliwang Khas Mataram', category: 'Kuliner', location: 'Mataram, Lombok', lat: -8.5833, lng: 116.1167, baseCost: 95000, notes: 'Pilih level pedas sesuai selera plus plecing kangkung.', tags: ['culinary', 'iconic', 'family'] },
    { title: 'Snorkeling Gili Trawangan', category: 'Wisata', location: 'Gili Trawangan, Lombok Utara', lat: -8.3483, lng: 116.0384, baseCost: 300000, notes: 'Sewa sepeda keliling pulau bebas kendaraan bermotor.', tags: ['iconic', 'healing'] },
    { title: 'Pantai Tanjung Aan', category: 'Wisata', location: 'Kuta, Lombok Tengah', lat: -8.9096, lng: 116.3228, baseCost: 50000, notes: 'Pasir putih lembut mirip merica, air jernih tenang.', tags: ['healing', 'budget', 'family'] },
    { title: 'Desa Adat Sade Sasak', category: 'Wisata', location: 'Rembitan, Lombok Tengah', lat: -8.8394, lng: 116.2921, baseCost: 40000, notes: 'Melihat rumah tradisional Sasak dan tenun ikat.', tags: ['iconic', 'budget', 'family'] },
    { title: 'Sate Rembiga Ibu Sinnaseh', category: 'Kuliner', location: 'Rembiga, Mataram', lat: -8.5567, lng: 116.1144, baseCost: 75000, notes: 'Sate daging sapi manis pedas khas Lombok.', tags: ['culinary', 'budget'] },
  ],
  'labuan bajo': [
    { title: 'Bukit Sylvia & Sunset View', category: 'Wisata', location: 'Labuan Bajo, Manggarai Barat', lat: -8.4631, lng: 119.8749, baseCost: 30000, notes: 'Trekking singkat 15 menit untuk sunset teluk Bajo.', tags: ['healing', 'budget', 'iconic'] },
    { title: 'Island Hopping Pulau Padar', category: 'Wisata', location: 'Taman Nasional Komodo', lat: -8.6476, lng: 119.5833, baseCost: 550000, notes: 'Berangkat pagi naik speedboat; pakai sepatu trekking.', tags: ['iconic', 'healing'] },
    { title: 'Pink Beach & Snorkeling', category: 'Wisata', location: 'Pulau Komodo, NTT', lat: -8.6012, lng: 119.5209, baseCost: 150000, notes: 'Pantai berpasir merah muda dengan terumbu karang dangkal.', tags: ['healing', 'family', 'iconic'] },
    { title: 'Kuliner Seafood Kampung Ujung', category: 'Kuliner', location: 'Jl. Soekarno Hatta, Labuan Bajo', lat: -8.4914, lng: 119.8772, baseCost: 130000, notes: 'Ikan bakar segar pilihan di pinggir pelabuhan malam hari.', tags: ['culinary', 'budget', 'family'] },
    { title: 'Gua Batu Cermin', category: 'Wisata', location: 'Batu Cermin, Labuan Bajo', lat: -8.4778, lng: 119.8959, baseCost: 60000, notes: 'Datang antara jam 09:00–11:00 saat sinar masuk celah gua.', tags: ['iconic', 'family', 'budget'] },
    { title: 'Kopi Flores & Santai di Marina', category: 'Kuliner', location: 'Waterfront Marina, Labuan Bajo', lat: -8.4963, lng: 119.8764, baseCost: 90000, notes: 'Nikmati kopi Manggarai sambil melihat kapal pinisi.', tags: ['healing', 'culinary'] },
  ],
  tokyo: [
    { title: 'Senso-ji Temple & Nakamise', category: 'Wisata', location: 'Asakusa, Taito', lat: 35.7148, lng: 139.7967, baseCost: 120000, notes: 'Datang pagi agar suasana kuil lebih tenang.', tags: ['iconic', 'budget', 'family'] },
    { title: 'Shibuya Crossing & Shibuya Sky', category: 'Wisata', location: 'Shibuya, Tokyo', lat: 35.6595, lng: 139.7004, baseCost: 260000, notes: 'Pesan slot Shibuya Sky sore hari menjelang senja.', tags: ['iconic', 'family'] },
    { title: 'Ramen & Street Food Shinjuku', category: 'Kuliner', location: 'Omoide Yokocho, Shinjuku', lat: 35.693, lng: 139.6995, baseCost: 200000, notes: 'Siapkan uang tunai Yen secukupnya untuk kedai kecil.', tags: ['culinary', 'iconic', 'budget'] },
    { title: 'Meiji Jingu & Taman Yoyogi', category: 'Wisata', location: 'Shibuya, Tokyo', lat: 35.6764, lng: 139.6993, baseCost: 50000, notes: 'Hutan teduh di tengah Tokyo yang cocok untuk jalan santai.', tags: ['healing', 'budget', 'family'] },
    { title: 'TeamLab Planets & Odaiba', category: 'Wisata', location: 'Toyosu, Koto', lat: 35.6491, lng: 139.7897, baseCost: 420000, notes: 'Pesan tiket online H-7; pakai celana mudah digulung.', tags: ['iconic', 'family'] },
    { title: 'Tsukiji Outer Market Sushi', category: 'Kuliner', location: 'Tsukiji, Chuo', lat: 35.6655, lng: 139.7707, baseCost: 230000, notes: 'Sarapan sushi segar, tamagoyaki, dan matcha.', tags: ['culinary', 'iconic'] },
    { title: 'Ueno Park & Ameyoko Market', category: 'Belanja', location: 'Ueno, Taito', lat: 35.7123, lng: 139.7745, baseCost: 150000, notes: 'Oleh-oleh snack Jepang dengan harga ramah kantong.', tags: ['budget', 'family'] },
  ],
  singapura: [
    { title: 'Jewel Changi Rain Vortex', category: 'Wisata', location: 'Changi Airport', lat: 1.3602, lng: 103.9897, baseCost: 100000, notes: 'Spot foto wajib dengan air terjun indoor tertinggi.', tags: ['iconic', 'family', 'budget'] },
    { title: 'Gardens by the Bay', category: 'Wisata', location: 'Marina Gardens Dr', lat: 1.2816, lng: 103.8636, baseCost: 340000, notes: 'Tonton pertunjukan lampu Garden Rhapsody jam 19:45.', tags: ['iconic', 'healing', 'family'] },
    { title: 'Hawker Food di Lau Pa Sat', category: 'Kuliner', location: '18 Raffles Quay', lat: 1.2806, lng: 103.8504, baseCost: 160000, notes: 'Coba Satay Street dan Hainanese Chicken Rice.', tags: ['culinary', 'budget', 'iconic'] },
    { title: 'Merlion Park & Marina Bay Walk', category: 'Wisata', location: 'One Fullerton', lat: 1.2868, lng: 103.8545, baseCost: 0, notes: 'Gratis, ikonik, dan nyaman untuk jalan sore.', tags: ['iconic', 'budget', 'healing'] },
    { title: 'Sentosa Island & S.E.A. Aquarium', category: 'Wisata', location: 'Sentosa Gateway', lat: 1.254, lng: 103.8238, baseCost: 620000, notes: 'Akses mudah dengan MRT ke HarbourFront + Sentosa Express.', tags: ['family', 'iconic'] },
    { title: 'Haji Lane & Kampong Glam', category: 'Belanja', location: 'Arab Street, Bugis', lat: 1.3009, lng: 103.8591, baseCost: 140000, notes: 'Kafe unik, mural warna-warni, dan kuliner halal.', tags: ['culinary', 'healing', 'budget'] },
  ],
  seoul: [
    { title: 'Gyeongbokgung Palace & Bukchon', category: 'Wisata', location: 'Jongno-gu, Seoul', lat: 37.5796, lng: 126.977, baseCost: 160000, notes: 'Sewa Hanbok untuk masuk istana gratis.', tags: ['iconic', 'family', 'budget'] },
    { title: 'Myeongdong Street Food & Shopping', category: 'Kuliner', location: 'Jung-gu, Seoul', lat: 37.5636, lng: 126.9826, baseCost: 240000, notes: 'Coba Tteokbokki, Hotteok, dan belanja skincare.', tags: ['culinary', 'iconic'] },
    { title: 'N Seoul Tower Namsan', category: 'Wisata', location: 'Yongsan-gu, Seoul', lat: 37.5512, lng: 126.9882, baseCost: 210000, notes: 'Pemandangan kota Seoul paling indah saat matahari terbenam.', tags: ['iconic', 'healing', 'family'] },
    { title: 'Hongdae Cafe & Busking', category: 'Kuliner', location: 'Mapo-gu, Seoul', lat: 37.5563, lng: 126.922, baseCost: 180000, notes: 'Suasana sore-malam kreatif dengan banyak kafe estetik.', tags: ['culinary', 'healing', 'budget'] },
    { title: 'Gwangjang Market Culinary', category: 'Kuliner', location: 'Jongno-gu, Seoul', lat: 37.57, lng: 126.9993, baseCost: 140000, notes: 'Pasar kuliner tradisional terkenal untuk Bindaetteok & Kal-guksu.', tags: ['culinary', 'budget'] },
    { title: 'Lotte World / Starfield COEX', category: 'Wisata', location: 'Songpa / Gangnam, Seoul', lat: 37.5111, lng: 127.0982, baseCost: 420000, notes: 'Taman bermain indoor & perpustakaan ikonik ramah keluarga.', tags: ['family', 'iconic'] },
  ],
  bangkok: [
    { title: 'Wat Arun & Sungai Chao Phraya', category: 'Wisata', location: 'Bangkok Yai', lat: 13.7437, lng: 100.4888, baseCost: 110000, notes: 'Naik boat umum dari dermaga Sathorn untuk pengalaman lokal.', tags: ['iconic', 'budget', 'family'] },
    { title: 'ICONSIAM SookSiam Culinary', category: 'Kuliner', location: 'Khlong San, Bangkok', lat: 13.7267, lng: 100.5105, baseCost: 170000, notes: 'Coba Mango Sticky Rice, Pad Thai, dan Thai Tea ber-AC.', tags: ['culinary', 'family', 'healing'] },
    { title: 'Jodd Fairs / Chatuchak Market', category: 'Belanja', location: 'Rama IX, Bangkok', lat: 13.7568, lng: 100.5665, baseCost: 220000, notes: 'Surga street food malam dan belanja fashion terjangkau.', tags: ['culinary', 'budget', 'iconic'] },
    { title: 'Lumphini Park & Kafe Sukhumvit', category: 'Wisata', location: 'Pathum Wan, Bangkok', lat: 13.7314, lng: 100.5414, baseCost: 85000, notes: 'Taman kota asri lalu lanjut ngopi santai.', tags: ['healing', 'budget'] },
    { title: 'Asiatique The Riverfront', category: 'Wisata', location: 'Charoen Krung, Bangkok', lat: 13.7045, lng: 100.5033, baseCost: 160000, notes: 'Jalan sore di tepi sungai dengan bianglala dan restoran.', tags: ['family', 'healing', 'iconic'] },
  ],
};
