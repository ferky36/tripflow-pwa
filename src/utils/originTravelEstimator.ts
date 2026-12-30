import type { LangCode } from '../types/models';
import { getCityCenterCoords } from './geoUtils';

export type TravelTransportMode = 'car' | 'public';

export interface OriginTravelEstimate {
  origin: string;
  mode: TravelTransportMode;
  tollCost: number;
  fuelCost: number;
  ticketCost: number;
  totalCost: number;
  distanceKm?: number;
  summary: string;
  source: 'gemini' | 'groq' | 'offline';
}

const ORIGIN_STORAGE_KEY = 'tripflow_user_origin';

const EXTRA_ORIGIN_COORDS: Record<string, [number, number]> = {
  bekasi: [-6.2383, 106.9756],
  tangerang: [-6.1783, 106.6319],
  'tangerang selatan': [-6.2886, 106.7179],
  depok: [-6.4025, 106.7942],
  bogor: [-6.5971, 106.806],
  cirebon: [-6.732, 108.5523],
  solo: [-7.5755, 110.8243],
  surakarta: [-7.5755, 110.8243],
  medan: [3.5952, 98.6722],
  palembang: [-2.9761, 104.7754],
  makassar: [-5.1477, 119.4327],
  balikpapan: [-1.2379, 116.8529],
  lampung: [-5.4292, 105.261],
  batam: [1.0456, 104.0305],
};

function resolveCoords(place: string): [number, number] {
  const lower = place.trim().toLowerCase();
  for (const [key, coords] of Object.entries(EXTRA_ORIGIN_COORDS)) {
    if (lower.includes(key)) return coords;
  }
  return getCityCenterCoords(place);
}

function haversineKm(a: [number, number], b: [number, number]): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function roundTo10k(value: number): number {
  return Math.max(0, Math.round(value / 10000) * 10000);
}

export function loadLastOrigin(): string {
  try {
    return typeof localStorage !== 'undefined'
      ? (localStorage.getItem(ORIGIN_STORAGE_KEY) ?? '').trim()
      : '';
  } catch {
    return '';
  }
}

export function persistLastOrigin(origin: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const clean = origin.trim();
    if (clean) {
      localStorage.setItem(ORIGIN_STORAGE_KEY, clean);
    } else {
      localStorage.removeItem(ORIGIN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Deterministic offline fallback estimator for round-trip travel cost
 * from user's home city to destination (toll + fuel for car, or tickets for public).
 */
export function estimateOriginTravelOffline(
  originRaw: string,
  destinationRaw: string,
  travelers: number,
  mode: TravelTransportMode,
  lang: LangCode = 'id'
): OriginTravelEstimate | null {
  const origin = originRaw.trim();
  const destination = destinationRaw.trim();
  if (origin.length < 2 || destination.length < 2) return null;

  if (origin.toLowerCase() === destination.toLowerCase()) {
    return {
      origin,
      mode,
      tollCost: 0,
      fuelCost: 0,
      ticketCost: 0,
      totalCost: 0,
      distanceKm: 0,
      summary:
        lang === 'id'
          ? 'Berangkat dari kota yang sama dengan tujuan'
          : 'Departing from the same city as destination',
      source: 'offline',
    };
  }

  const straightKm = haversineKm(resolveCoords(origin), resolveCoords(destination));
  const roadKm = Math.max(15, Math.round(straightKm * 1.25));
  const safeTravelers = Math.max(1, travelers);

  // Very long distance / likely cross-island or international flight
  if (straightKm > 850 || mode === 'public') {
    const perPersonRoundTrip =
      straightKm > 1800
        ? 4500000
        : straightKm > 850
          ? 2200000
          : straightKm > 300
            ? 850000
            : 320000;
    const ticketCost = roundTo10k(perPersonRoundTrip * safeTravelers);
    return {
      origin,
      mode,
      tollCost: 0,
      fuelCost: 0,
      ticketCost,
      totalCost: ticketCost,
      distanceKm: roadKm,
      summary:
        lang === 'id'
          ? `${origin} ↔ ${destination} (~${roadKm} km • estimasi tiket PP ${safeTravelers} org)`
          : `${origin} ↔ ${destination} (~${roadKm} km • est. round-trip fare for ${safeTravelers})`,
      source: 'offline',
    };
  }

  // Private car road-trip estimate (round-trip: 2x roadKm, ~12 km/L @ Rp 12.500/L, ~Rp 950/km toll)
  const roundTripKm = roadKm * 2;
  const fuelCost = roundTo10k((roundTripKm / 12) * 12500);
  const tollCost = roadKm >= 35 ? roundTo10k(roundTripKm * 950) : 0;
  const totalCost = tollCost + fuelCost;

  return {
    origin,
    mode: 'car',
    tollCost,
    fuelCost,
    ticketCost: 0,
    totalCost,
    distanceKm: roadKm,
    summary:
      lang === 'id'
        ? `${origin} ↔ ${destination} (~${roadKm} km/arah • estimasi tol & bensin PP)`
        : `${origin} ↔ ${destination} (~${roadKm} km one-way • est. round-trip toll & fuel)`,
    source: 'offline',
  };
}
