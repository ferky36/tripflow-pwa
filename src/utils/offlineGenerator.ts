import type { ActivityCategory, PackingCategory } from '../types/models';

export type TravelStyle =
  | 'Eksplorasi & Kuliner'
  | 'Santai & Healing'
  | 'Hemat / Backpacker'
  | 'Keluarga & Anak';

export interface GeneratedActivity {
  dayNumber: number;
  sortOrder: number;
  time: string;
  title: string;
  category: ActivityCategory;
  location: string;
  lat?: number;
  lng?: number;
  estimatedCost: number;
  notes: string;
}

export interface GeneratedPlan {
  tripName: string;
  destination: string;
  daysCount: number;
  travelers: number;
  style: TravelStyle;
  budgetTarget: number;
  activities: GeneratedActivity[];
  packingItems: Array<{ text: string; category: PackingCategory }>;
}

interface SpotPreset {
  title: string;
  category: ActivityCategory;
  location: string;
  lat: number;
  lng: number;
  baseCost: number;
  notes: string;
}

export const POPULAR_DESTINATIONS = [
  'Bali',
  'Yogyakarta',
  'Tokyo',
  'Singapura',
  'Seoul',
  'Bangkok',
  'Lombok',
  'Bandung',
] as const;

const PRESETS: Record<string, SpotPreset[]> = {
  bali: [
    { title: 'Tiba & Check-in Ubud', category: 'Hotel', location: 'Ubud, Gianyar', lat: -8.5069, lng: 115.2625, baseCost: 250000, notes: 'Istirahat sejenak sebelum eksplorasi.' },
    { title: 'Tegalalang Rice Terrace', category: 'Wisata', location: 'Tegalalang, Gianyar', lat: -8.4312, lng: 115.2793, baseCost: 120000, notes: 'Datang pagi untuk suasana sejuk.' },
    { title: 'Bebek Tepi Sawah', category: 'Kuliner', location: 'Jl. Raya Goa Gajah, Ubud', lat: -8.5236, lng: 115.2768, baseCost: 180000, notes: 'Menu favorit bebek goreng crispy.' },
    { title: 'Pantai Sanur & Kelapa Muda', category: 'Wisata', location: 'Sanur, Denpasar', lat: -8.6905, lng: 115.2634, baseCost: 100000, notes: 'Cocok untuk jalan sore santai.' },
    { title: 'Pura Uluwatu & Tari Kecak', category: 'Wisata', location: 'Pecatu, Badung', lat: -8.8291, lng: 115.0849, baseCost: 200000, notes: 'Datang jam 16:00 sebelum sunset.' },
    { title: 'Seafood Jimbaran Sunset', category: 'Kuliner', location: 'Pantai Jimbaran', lat: -8.7745, lng: 115.1669, baseCost: 250000, notes: 'Makan malam di pinggir pantai.' },
  ],
  yogyakarta: [
    { title: 'Jalan-jalan Malioboro & Beringharjo', category: 'Belanja', location: 'Jl. Malioboro, Yogyakarta', lat: -7.7926, lng: 110.3658, baseCost: 150000, notes: 'Cari batik dan jajanan tradisional.' },
    { title: 'Gudeg Yu Djum Wijilan', category: 'Kuliner', location: 'Wijilan, Kraton', lat: -7.8047, lng: 110.3669, baseCost: 75000, notes: 'Kuliner ikonik khas Jogja.' },
    { title: 'Candi Prambanan', category: 'Wisata', location: 'Sleman, DIY', lat: -7.752, lng: 110.4915, baseCost: 100000, notes: 'Sore hari sangat fotogenik.' },
    { title: 'Taman Sari & Keraton', category: 'Wisata', location: 'Kraton, Yogyakarta', lat: -7.81, lng: 110.3593, baseCost: 60000, notes: 'Eksplorasi sejarah kesultanan.' },
    { title: 'Ngopi di Kopi Klotok Kaliurang', category: 'Kuliner', location: 'Pakem, Sleman', lat: -7.6596, lng: 110.4227, baseCost: 80000, notes: 'Wajib coba pisang goreng hangat.' },
  ],
  tokyo: [
    { title: 'Senso-ji Temple & Nakamise', category: 'Wisata', location: 'Asakusa, Taito', lat: 35.7148, lng: 139.7967, baseCost: 150000, notes: 'Datang pagi agar tidak terlalu padat.' },
    { title: 'Shibuya Crossing & Hachiko', category: 'Wisata', location: 'Shibuya, Tokyo', lat: 35.6595, lng: 139.7004, baseCost: 100000, notes: 'Lanjut naik Shibuya Sky sore hari.' },
    { title: 'Ramen & Street Food Shinjuku', category: 'Kuliner', location: 'Omoide Yokocho, Shinjuku', lat: 35.693, lng: 139.6995, baseCost: 220000, notes: 'Bawa uang tunai Yen secukupnya.' },
    { title: 'Meiji Jingu & Harajuku', category: 'Wisata', location: 'Shibuya, Tokyo', lat: 35.6764, lng: 139.6993, baseCost: 180000, notes: 'Eksplor Takeshita Street.' },
    { title: 'TeamLab Planets & Odaiba', category: 'Wisata', location: 'Toyosu, Koto', lat: 35.6491, lng: 139.7897, baseCost: 420000, notes: 'Pesan tiket online H-7.' },
  ],
  singapura: [
    { title: 'Jewel Changi Rain Vortex', category: 'Wisata', location: 'Changi Airport', lat: 1.3602, lng: 103.9897, baseCost: 120000, notes: 'Spot foto wajib saat tiba.' },
    { title: 'Gardens by the Bay', category: 'Wisata', location: 'Marina Gardens Dr', lat: 1.2816, lng: 103.8636, baseCost: 350000, notes: 'Tonton Garden Rhapsody jam 19:45.' },
    { title: 'Hawker Food di Lau Pa Sat', category: 'Kuliner', location: '18 Raffles Quay', lat: 1.2806, lng: 103.8504, baseCost: 180000, notes: 'Coba Satay Street malam hari.' },
    { title: 'Merlion Park & Marina Bay', category: 'Wisata', location: 'One Fullerton', lat: 1.2868, lng: 103.8545, baseCost: 0, notes: 'Gratis dan ikonik.' },
    { title: 'Sentosa Island & Universal Studios', category: 'Wisata', location: 'Sentosa Gateway', lat: 1.254, lng: 103.8238, baseCost: 950000, notes: 'Pakai MRT + Sentosa Express.' },
  ],
  seoul: [
    { title: 'Gyeongbokgung Palace & Bukchon', category: 'Wisata', location: 'Jongno-gu, Seoul', lat: 37.5796, lng: 126.977, baseCost: 180000, notes: 'Sewa Hanbok untuk masuk gratis.' },
    { title: 'Myeongdong Street Food & Shopping', category: 'Kuliner', location: 'Jung-gu, Seoul', lat: 37.5636, lng: 126.9826, baseCost: 260000, notes: 'Coba Tteokbokki & Hotteok.' },
    { title: 'N Seoul Tower Namsan', category: 'Wisata', location: 'Yongsan-gu, Seoul', lat: 37.5512, lng: 126.9882, baseCost: 220000, notes: 'Indah saat matahari terbenam.' },
    { title: 'Hongdae Cafe & Busking', category: 'Kuliner', location: 'Mapo-gu, Seoul', lat: 37.5563, lng: 126.922, baseCost: 200000, notes: 'Suasana malam sangat hidup.' },
  ],
  bangkok: [
    { title: 'Wat Arun & Sungai Chao Phraya', category: 'Wisata', location: 'Bangkok Yai', lat: 13.7437, lng: 100.4888, baseCost: 120000, notes: 'Naik boat umum dari dermaga Sathorn.' },
    { title: 'ICONSIAM Floating Market', category: 'Kuliner', location: 'Khlong San, Bangkok', lat: 13.7267, lng: 100.5105, baseCost: 180000, notes: 'Coba Mango Sticky Rice & Pad Thai.' },
    { title: 'Chatuchak / Jodd Fairs Night Market', category: 'Belanja', location: 'Rama IX, Bangkok', lat: 13.7568, lng: 100.5665, baseCost: 250000, notes: 'Kuliner malam dan oleh-oleh.' },
  ],
  lombok: [
    { title: 'Pantai Kuta Mandalika & Bukit Merese', category: 'Wisata', location: 'Pujut, Lombok Tengah', lat: -8.9125, lng: 116.3183, baseCost: 100000, notes: 'Spot sunset terbaik di selatan Lombok.' },
    { title: 'Ayam Taliwang Khas Mataram', category: 'Kuliner', location: 'Mataram, Lombok', lat: -8.5833, lng: 116.1167, baseCost: 120000, notes: 'Pilih level pedas sesuai selera.' },
    { title: 'Snorkeling Gili Trawangan', category: 'Wisata', location: 'Gili Trawangan, Lombok Utara', lat: -8.3483, lng: 116.0384, baseCost: 350000, notes: 'Sewa sepeda keliling pulau.' },
  ],
  bandung: [
    { title: 'Braga Heritage Walk & Kopi', category: 'Kuliner', location: 'Jl. Braga, Bandung', lat: -6.9178, lng: 107.6095, baseCost: 120000, notes: 'Foto-foto bangunan klasik.' },
    { title: 'Orchid Forest Cikole Lembang', category: 'Wisata', location: 'Lembang, Bandung Barat', lat: -6.7805, lng: 107.6375, baseCost: 150000, notes: 'Bawa jaket karena udara dingin.' },
    { title: 'Kuliner Batagor & Cihampelas', category: 'Kuliner', location: 'Bandung Kota', lat: -6.8935, lng: 107.605, baseCost: 110000, notes: 'Cocok untuk oleh-oleh sebelum pulang.' },
  ],
};

const TIME_SLOTS = ['09:00', '12:30', '16:00', '19:00'];

export function generateOfflineItinerary(
  destinationRaw: string,
  daysCount: number,
  travelers: number,
  style: TravelStyle
): GeneratedPlan {
  const destination = destinationRaw.trim() || 'Bali';
  const key = destination.toLowerCase();
  const presetList = PRESETS[key];
  const styleMultiplier =
    style === 'Hemat / Backpacker'
      ? 0.7
      : style === 'Santai & Healing'
      ? 1.15
      : style === 'Keluarga & Anak'
      ? 1.25
      : 1;

  const activities: GeneratedActivity[] = [];
  const slotsPerDay = style === 'Santai & Healing' ? 2 : 3;

  let spotCursor = 0;
  for (let d = 1; d <= daysCount; d++) {
    for (let s = 0; s < slotsPerDay; s++) {
      if (presetList && spotCursor < presetList.length) {
        const spot = presetList[spotCursor++];
        activities.push({
          dayNumber: d,
          sortOrder: s,
          time: TIME_SLOTS[s],
          title: spot.title,
          category: spot.category,
          location: spot.location,
          lat: spot.lat,
          lng: spot.lng,
          estimatedCost: Math.round(spot.baseCost * travelers * styleMultiplier),
          notes: spot.notes,
        });
      } else {
        const genericTitles: Array<{ title: string; cat: ActivityCategory; cost: number }> = [
          { title: `Eksplorasi Ikonik ${destination}`, cat: 'Wisata', cost: 120000 },
          { title: `Kuliner Lokal Favorit ${destination}`, cat: 'Kuliner', cost: 140000 },
          { title: `Belanja Oleh-oleh & Santai di ${destination}`, cat: 'Belanja', cost: 160000 },
        ];
        const g = genericTitles[(d + s) % genericTitles.length];
        activities.push({
          dayNumber: d,
          sortOrder: s,
          time: TIME_SLOTS[s],
          title: d === 1 && s === 0 ? `Tiba & Check-in di ${destination}` : g.title,
          category: d === 1 && s === 0 ? 'Hotel' : g.cat,
          location: `${destination}`,
          estimatedCost: Math.round(g.cost * travelers * styleMultiplier),
          notes: `Rekomendasi otomatis gaya ${style}.`,
        });
      }
    }
  }

  const estimatedTotal = activities.reduce((sum, a) => sum + a.estimatedCost, 0);
  const hotelEstimate = Math.round(650000 * Math.max(1, daysCount - 1) * styleMultiplier);
  const budgetTarget = Math.max(1500000, Math.round((estimatedTotal + hotelEstimate) / 100000) * 100000);

  const isInternational = ['tokyo', 'singapura', 'seoul', 'bangkok'].includes(key);
  const packingItems: Array<{ text: string; category: PackingCategory }> = [
    { text: isInternational ? 'Paspor & E-Ticket' : 'KTP & Boarding Pass', category: 'Dokumen' },
    { text: 'Powerbank & Kabel Charger', category: 'Elektronik' },
    { text: isInternational ? 'Universal Travel Adapter' : 'Charger HP', category: 'Elektronik' },
    { text: `Pakaian Nyaman (${daysCount} Hari)`, category: 'Pakaian' },
    { text: 'Obat Pribadi & P3K Ringan', category: 'Kesehatan' },
    { text: 'Sunblock & Toiletries', category: 'Pribadi' },
  ];

  return {
    tripName: `${destination} Trip ${new Date().getFullYear()}`,
    destination,
    daysCount,
    travelers,
    style,
    budgetTarget,
    activities,
    packingItems,
  };
}
