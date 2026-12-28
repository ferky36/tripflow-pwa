import type { LangCode } from '../types/models';

export interface CoordPoint {
  id?: number;
  lat?: number;
  lng?: number;
}

export interface RouteLegMetric {
  distanceKm: number;
  durationMin: number;
  source: 'osrm' | 'estimate';
}

export const DAY_COLORS = [
  '#0D9488', // Day 1: Teal
  '#EA580C', // Day 2: Orange
  '#0284C7', // Day 3: Sky Blue
  '#059669', // Day 4: Emerald
  '#7C3AED', // Day 5: Violet
  '#DB2777', // Day 6: Rose
] as const;

export function getDayColor(dayNumber: number): string {
  const idx = Math.max(0, dayNumber - 1) % DAY_COLORS.length;
  return DAY_COLORS[idx];
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Offline Haversine estimate adjusted with 1.3x road tortuosity factor & ~30 km/h urban/tourism speed.
 */
export function estimateLegHaversine(from: CoordPoint, to: CoordPoint): RouteLegMetric | null {
  if (
    typeof from.lat !== 'number' ||
    typeof from.lng !== 'number' ||
    typeof to.lat !== 'number' ||
    typeof to.lng !== 'number'
  ) {
    return null;
  }

  const straightKm = haversineDistanceKm(from.lat, from.lng, to.lat, to.lng);
  const roadKm = Math.max(0.1, Number((straightKm * 1.3).toFixed(1)));
  const durationMin = Math.max(2, Math.round((roadKm / 30) * 60));

  return { distanceKm: roadKm, durationMin, source: 'estimate' };
}

export function formatLegMetric(metric: RouteLegMetric, lang: LangCode): string {
  const prefix = metric.source === 'estimate' ? '~' : '';
  const distStr =
    metric.distanceKm < 1
      ? `${Math.round(metric.distanceKm * 1000)} m`
      : `${metric.distanceKm.toFixed(1).replace('.', lang === 'id' ? ',' : '.')} km`;

  const hrs = Math.floor(metric.durationMin / 60);
  const mins = metric.durationMin % 60;
  let durStr: string;
  if (hrs > 0) {
    durStr =
      lang === 'id'
        ? mins > 0
          ? `${hrs}j ${mins}m`
          : `${hrs} jam`
        : mins > 0
        ? `${hrs}h ${mins}m`
        : `${hrs}h`;
  } else {
    durStr = lang === 'id' ? `${mins} mnt` : `${mins} min`;
  }

  return `${prefix}${distStr} • ${prefix}${durStr}`;
}

export function makeLegKey(fromId: number | undefined, toId: number | undefined): string {
  return `${fromId ?? 'a'}->${toId ?? 'b'}`;
}

/**
 * Sums consecutive leg distance & duration within a single day's ordered stops.
 * Returns null if the day has no computed legs (< 2 pinned stops).
 */
export function summarizeDayLegs(
  stops: CoordPoint[],
  legMetrics: Map<string, RouteLegMetric>
): RouteLegMetric | null {
  let distanceKm = 0;
  let durationMin = 0;
  let hasAny = false;
  let hasEstimate = false;

  for (let i = 0; i + 1 < stops.length; i++) {
    const leg = legMetrics.get(makeLegKey(stops[i].id, stops[i + 1].id));
    if (!leg) continue;
    hasAny = true;
    distanceKm += leg.distanceKm;
    durationMin += leg.durationMin;
    if (leg.source === 'estimate') hasEstimate = true;
  }

  if (!hasAny) return null;
  return {
    distanceKm: Number(distanceKm.toFixed(1)),
    durationMin: Math.round(durationMin),
    source: hasEstimate ? 'estimate' : 'osrm',
  };
}

export interface MultiDayRouteSummary {
  overall: RouteLegMetric | null;
  perDay: Map<number, RouteLegMetric>;
}

/**
 * Computes per-day and overall route totals across multiple days without ever adding cross-day legs.
 */
export function summarizeAllDaysLegs<T extends CoordPoint & { dayNumber: number }>(
  activities: T[],
  legMetrics: Map<string, RouteLegMetric>
): MultiDayRouteSummary {
  const byDay = new Map<number, T[]>();
  for (const act of activities) {
    const arr = byDay.get(act.dayNumber) ?? [];
    arr.push(act);
    byDay.set(act.dayNumber, arr);
  }

  const perDay = new Map<number, RouteLegMetric>();
  let totalDist = 0;
  let totalDur = 0;
  let hasEstimate = false;

  for (const [dayNum, stops] of byDay.entries()) {
    const daySummary = summarizeDayLegs(stops, legMetrics);
    if (daySummary) {
      perDay.set(dayNum, daySummary);
      totalDist += daySummary.distanceKm;
      totalDur += daySummary.durationMin;
      if (daySummary.source === 'estimate') hasEstimate = true;
    }
  }

  const overall: RouteLegMetric | null =
    perDay.size > 0
      ? {
          distanceKm: Number(totalDist.toFixed(1)),
          durationMin: Math.round(totalDur),
          source: hasEstimate ? 'estimate' : 'osrm',
        }
      : null;

  return { overall, perDay };
}

export interface DayRouteData {
  legs: Map<string, RouteLegMetric>;
  roadGeometry: Array<[number, number]> | null; // [lat, lng][] from OSRM
}

const osrmCache = new Map<
  string,
  { legs: RouteLegMetric[]; roadGeometry: Array<[number, number]> | null }
>();

/**
 * Calibrates OSRM free-flow European speed to realistic urban/tourism driving duration
 * (~24 km/h typical traffic + intersections) so estimates match real-world travel closely.
 */
export function calibrateRoadDurationMin(distanceKm: number, rawOsrmMinutes: number): number {
  const urbanMin = Math.round((distanceKm / 24) * 60);
  const adjustedOsrm = Math.round(rawOsrmMinutes * 1.85);
  return Math.max(2, Math.max(urbanMin, adjustedOsrm));
}

/**
 * Fetches real driving road distance, realistic duration, AND road polyline geometry
 * via public OSRM (free, no API key, cached in-memory). Falls back cleanly to Haversine offline.
 */
export async function fetchHybridDayRoute(dayStops: CoordPoint[]): Promise<DayRouteData> {
  const legs = new Map<string, RouteLegMetric>();

  // 1. Seed immediately with Haversine estimates for consecutive pinned stops
  for (let i = 0; i < dayStops.length - 1; i++) {
    const est = estimateLegHaversine(dayStops[i], dayStops[i + 1]);
    if (est) {
      legs.set(makeLegKey(dayStops[i].id, dayStops[i + 1].id), est);
    }
  }

  const pinnedIndices: number[] = [];
  dayStops.forEach((s, idx) => {
    if (typeof s.lat === 'number' && typeof s.lng === 'number') {
      pinnedIndices.push(idx);
    }
  });

  if (pinnedIndices.length < 2 || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { legs, roadGeometry: null };
  }

  const coordString = pinnedIndices
    .map((idx) => `${dayStops[idx].lng},${dayStops[idx].lat}`)
    .join(';');

  const cached = osrmCache.get(coordString);
  if (cached) {
    applyOsrmLegs(dayStops, pinnedIndices, cached.legs, legs);
    return { legs, roadGeometry: cached.roadGeometry };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${coordString}?overview=simplified&geometries=geojson&steps=false`,
      { signal: controller.signal }
    );
    if (!res.ok) return { legs, roadGeometry: null };
    const data = (await res.json()) as {
      routes?: Array<{
        legs?: Array<{ distance: number; duration: number }>;
        geometry?: { coordinates?: Array<[number, number]> };
      }>;
    };
    const route = data.routes?.[0];
    const rawLegs = route?.legs;
    if (!rawLegs || rawLegs.length === 0) return { legs, roadGeometry: null };

    const parsedLegs: RouteLegMetric[] = rawLegs.map((leg) => {
      const distanceKm = Math.max(0.1, Number((leg.distance / 1000).toFixed(1)));
      const rawMin = leg.duration / 60;
      return {
        distanceKm,
        durationMin: calibrateRoadDurationMin(distanceKm, rawMin),
        source: 'osrm',
      };
    });

    const rawCoords = route?.geometry?.coordinates;
    const roadGeometry: Array<[number, number]> | null =
      rawCoords && rawCoords.length >= 2
        ? rawCoords.map(([lng, lat]) => [lat, lng])
        : null;

    osrmCache.set(coordString, { legs: parsedLegs, roadGeometry });
    applyOsrmLegs(dayStops, pinnedIndices, parsedLegs, legs);
    return { legs, roadGeometry };
  } catch {
    return { legs, roadGeometry: null };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchHybridDayLegs(
  dayStops: CoordPoint[]
): Promise<Map<string, RouteLegMetric>> {
  const { legs } = await fetchHybridDayRoute(dayStops);
  return legs;
}

function applyOsrmLegs(
  dayStops: CoordPoint[],
  pinnedIndices: number[],
  legs: RouteLegMetric[],
  target: Map<string, RouteLegMetric>
): void {
  for (let i = 0; i < legs.length && i + 1 < pinnedIndices.length; i++) {
    const fromIdx = pinnedIndices[i];
    const toIdx = pinnedIndices[i + 1];
    // Only attach if stops are consecutive in the itinerary
    if (toIdx === fromIdx + 1) {
      target.set(makeLegKey(dayStops[fromIdx].id, dayStops[toIdx].id), legs[i]);
    }
  }
}
