import type { ActivityCategory, PackingCategory } from '../types/models';
import type { OriginTravelEstimate } from './originTravelEstimator';
import {
  DESTINATION_PRESETS,
  INTERNATIONAL_DESTINATIONS,
  NATURE_BEACH_DESTINATIONS,
  POPULAR_DESTINATIONS,
  type SpotPreset,
  type SpotTag,
} from './destinationPresets';

export { POPULAR_DESTINATIONS };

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

export interface BudgetBreakdown {
  accommodation: number;
  culinary: number;
  activities: number;
  transport: number;
  originTravel?: number;
}

export interface GeneratedPlan {
  tripName: string;
  destination: string;
  daysCount: number;
  travelers: number;
  style: TravelStyle;
  budgetTarget: number;
  budgetBreakdown: BudgetBreakdown;
  originTravel?: OriginTravelEstimate;
  activities: GeneratedActivity[];
  packingItems: Array<{ text: string; category: PackingCategory }>;
}

interface StyleProfile {
  multiplier: number;
  timeSlots: string[];
  preferredTags: SpotTag[];
}

const STYLE_PROFILES: Record<TravelStyle, StyleProfile> = {
  'Eksplorasi & Kuliner': {
    multiplier: 1,
    timeSlots: ['09:00', '12:30', '16:30'],
    preferredTags: ['iconic', 'culinary'],
  },
  'Santai & Healing': {
    multiplier: 1.12,
    timeSlots: ['10:00', '15:30'],
    preferredTags: ['healing', 'culinary'],
  },
  'Hemat / Backpacker': {
    multiplier: 0.7,
    timeSlots: ['08:30', '12:30', '16:30'],
    preferredTags: ['budget', 'iconic'],
  },
  'Keluarga & Anak': {
    multiplier: 1.2,
    timeSlots: ['09:30', '13:00', '16:00'],
    preferredTags: ['family', 'culinary'],
  },
};

function prioritizeSpots(
  spots: SpotPreset[],
  preferredTags: SpotTag[],
  variationSeed: number
): SpotPreset[] {
  const scored = spots.map((spot, idx) => {
    const tagScore = preferredTags.reduce(
      (acc, tag, tIdx) => acc + (spot.tags.includes(tag) ? 3 - tIdx : 0),
      0
    );
    return { spot, tagScore, idx };
  });

  scored.sort((a, b) => b.tagScore - a.tagScore || a.idx - b.idx);
  const ordered = scored.map((item) => item.spot);

  if (variationSeed <= 0 || ordered.length <= 1) return ordered;
  const shift = variationSeed % ordered.length;
  return [...ordered.slice(shift), ...ordered.slice(0, shift)];
}

export function computeBudgetBreakdown(
  activities: GeneratedActivity[],
  daysCount: number,
  travelers: number,
  style: TravelStyle,
  originTravelCost = 0
): BudgetBreakdown {
  const multiplier = STYLE_PROFILES[style].multiplier;
  const culinary = activities
    .filter((a) => a.category === 'Kuliner')
    .reduce((sum, a) => sum + a.estimatedCost, 0);
  const activityTickets = activities
    .filter((a) => a.category !== 'Kuliner' && a.category !== 'Hotel')
    .reduce((sum, a) => sum + a.estimatedCost, 0);
  const hotelActivities = activities
    .filter((a) => a.category === 'Hotel')
    .reduce((sum, a) => sum + a.estimatedCost, 0);

  const accommodation =
    hotelActivities + Math.round(550000 * Math.max(1, daysCount - 1) * multiplier);
  const transport = Math.round(120000 * daysCount * Math.max(1, Math.ceil(travelers / 2)) * multiplier);
  const safeOriginTravel = Math.max(0, Math.round(originTravelCost / 1000) * 1000);

  return {
    accommodation: Math.round(accommodation / 10000) * 10000,
    culinary: Math.round(culinary / 10000) * 10000,
    activities: Math.round(activityTickets / 10000) * 10000,
    transport: Math.round(transport / 10000) * 10000,
    originTravel: safeOriginTravel > 0 ? safeOriginTravel : undefined,
  };
}

export function estimateBudgetTarget(
  activities: GeneratedActivity[],
  daysCount: number,
  style: TravelStyle,
  travelers = 2,
  originTravelCost = 0
): number {
  const b = computeBudgetBreakdown(activities, daysCount, travelers, style, originTravelCost);
  const sum = b.accommodation + b.culinary + b.activities + b.transport + (b.originTravel ?? 0);
  return Math.max(1000000, Math.round(sum / 100000) * 100000);
}

export function generateOfflineItinerary(
  destinationRaw: string,
  daysCount: number,
  travelers: number,
  style: TravelStyle,
  variationSeed = 0
): GeneratedPlan {
  const destination = destinationRaw.trim() || 'Bali';
  const key = destination.toLowerCase();
  const profile = STYLE_PROFILES[style];
  const rawPresets = DESTINATION_PRESETS[key];
  const orderedPresets = rawPresets
    ? prioritizeSpots(rawPresets, profile.preferredTags, variationSeed)
    : undefined;

  const activities: GeneratedActivity[] = [];
  const slotsPerDay = profile.timeSlots.length;

  let spotCursor = 0;
  for (let d = 1; d <= daysCount; d++) {
    for (let s = 0; s < slotsPerDay; s++) {
      const time = profile.timeSlots[s];
      if (orderedPresets && spotCursor < orderedPresets.length) {
        const spot = orderedPresets[spotCursor++];
        activities.push({
          dayNumber: d,
          sortOrder: s,
          time,
          title: spot.title,
          category: spot.category,
          location: spot.location,
          lat: spot.lat,
          lng: spot.lng,
          estimatedCost: Math.round(spot.baseCost * travelers * profile.multiplier),
          notes: spot.notes,
        });
      } else {
        const genericPool: Array<{ title: string; cat: ActivityCategory; cost: number; note: string }> = [
          {
            title: `Eksplorasi Spot Ikonik ${destination}`,
            cat: 'Wisata',
            cost: 100000,
            note: `Kunjungi destinasi utama ${destination} sesuai ritme ${style}.`,
          },
          {
            title: `Kuliner Lokal Populer ${destination}`,
            cat: 'Kuliner',
            cost: 120000,
            note: `Cicipi hidangan khas daerah di sekitar pusat ${destination}.`,
          },
          {
            title: `Belanja Oleh-oleh & Kafe ${destination}`,
            cat: 'Belanja',
            cost: 140000,
            note: `Waktu santai mencari buah tangan khas ${destination}.`,
          },
        ];
        const g = genericPool[(d + s + variationSeed) % genericPool.length];
        const isFirstCheckIn = d === 1 && s === 0;
        activities.push({
          dayNumber: d,
          sortOrder: s,
          time,
          title: isFirstCheckIn ? `Tiba & Check-in di ${destination}` : g.title,
          category: isFirstCheckIn ? 'Hotel' : g.cat,
          location: destination,
          estimatedCost: Math.round((isFirstCheckIn ? 150000 : g.cost) * travelers * profile.multiplier),
          notes: isFirstCheckIn ? 'Simpan bagasi & istirahat sejenak sebelum mulai jalan.' : g.note,
        });
      }
    }
  }

  const budgetBreakdown = computeBudgetBreakdown(activities, daysCount, travelers, style);
  const budgetTarget = estimateBudgetTarget(activities, daysCount, style, travelers);
  const isInternational = INTERNATIONAL_DESTINATIONS.has(key);
  const isNatureOrBeach = NATURE_BEACH_DESTINATIONS.has(key);

  const packingItems: Array<{ text: string; category: PackingCategory }> = [
    { text: isInternational ? 'Paspor, Visa & E-Ticket' : 'KTP & E-Ticket / Booking', category: 'Dokumen' },
    { text: 'Powerbank & Kabel Charger', category: 'Elektronik' },
    ...(isInternational
      ? [{ text: 'Universal Travel Adapter & eSIM/WiFi', category: 'Elektronik' as PackingCategory }]
      : []),
    { text: `Pakaian Nyaman (${daysCount} Hari)`, category: 'Pakaian' },
    ...(isNatureOrBeach
      ? [{ text: 'Jaket Ringan / Sandal Outdoor', category: 'Pakaian' as PackingCategory }]
      : []),
    { text: 'Obat Pribadi & P3K Ringan', category: 'Kesehatan' },
    { text: 'Sunblock & Toiletries', category: 'Pribadi' },
    ...(style === 'Keluarga & Anak'
      ? [{ text: 'Camilan & Perlengkapan Anak', category: 'Umum' as PackingCategory }]
      : []),
  ];

  return {
    tripName: `${destination} ${daysCount}H`,
    destination,
    daysCount,
    travelers,
    style,
    budgetTarget,
    budgetBreakdown,
    activities,
    packingItems,
  };
}
