import type { Activity } from '../types/models';
import { haversineDistanceKm } from './routeMetrics';

export interface RouteSlotPatch {
  id: number;
  time: string;
  sortOrder: number;
}

export interface RouteOptimizationResult {
  changed: boolean;
  originalDistanceKm: number;
  optimizedDistanceKm: number;
  savedKm: number;
  updates: RouteSlotPatch[];
  previousSnapshot: RouteSlotPatch[];
}

function isPinnedActivity(act: Activity): act is Activity & { id: number; lat: number; lng: number } {
  return (
    typeof act.id === 'number' &&
    typeof act.lat === 'number' &&
    typeof act.lng === 'number' &&
    Number.isFinite(act.lat) &&
    Number.isFinite(act.lng)
  );
}

function pathDistanceKm(stops: Array<{ lat: number; lng: number }>): number {
  let total = 0;
  for (let i = 0; i < stops.length - 1; i++) {
    total += haversineDistanceKm(
      stops[i].lat,
      stops[i].lng,
      stops[i + 1].lat,
      stops[i + 1].lng
    );
  }
  return total;
}

/**
 * Nearest-Neighbor starting from index 0 (preserves the day's starting location),
 * followed by 2-Opt local refinement (also keeping index 0 fixed).
 */
function solveOpenTsp<T extends { lat: number; lng: number }>(stops: T[]): T[] {
  if (stops.length <= 2) return [...stops];

  const remaining = stops.slice(1);
  const route: T[] = [stops[0]];

  while (remaining.length > 0) {
    const last = route[route.length - 1];
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = haversineDistanceKm(
        last.lat,
        last.lng,
        remaining[i].lat,
        remaining[i].lng
      );
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    route.push(remaining.splice(bestIdx, 1)[0]);
  }

  // 2-Opt refinement keeping route[0] fixed
  let improved = true;
  let guard = 0;
  while (improved && guard < 40) {
    improved = false;
    guard += 1;
    for (let i = 1; i < route.length - 1; i++) {
      for (let k = i + 1; k < route.length; k++) {
        const candidate = [
          ...route.slice(0, i),
          ...route.slice(i, k + 1).reverse(),
          ...route.slice(k + 1),
        ];
        if (pathDistanceKm(candidate) + 0.05 < pathDistanceKm(route)) {
          route.splice(0, route.length, ...candidate);
          improved = true;
        }
      }
    }
  }

  return route;
}

/**
 * Optimizes the visiting order of pinned activities in a single day while preserving
 * the first pinned stop as the origin and reassigning original chronological time slots.
 */
export function optimizeDayRouteOrder(dayActivities: Activity[]): RouteOptimizationResult {
  const pinned = dayActivities.filter(isPinnedActivity);
  if (pinned.length < 3) {
    return {
      changed: false,
      originalDistanceKm: 0,
      optimizedDistanceKm: 0,
      savedKm: 0,
      updates: [],
      previousSnapshot: [],
    };
  }

  const originalDistanceKm = pathDistanceKm(pinned);
  const optimized = solveOpenTsp(pinned);
  const optimizedDistanceKm = pathDistanceKm(optimized);
  const savedKm = Math.max(0, Number((originalDistanceKm - optimizedDistanceKm).toFixed(1)));

  const orderChanged = optimized.some((act, idx) => act.id !== pinned[idx].id);
  if (!orderChanged || savedKm < 0.1) {
    return {
      changed: false,
      originalDistanceKm: Number(originalDistanceKm.toFixed(1)),
      optimizedDistanceKm: Number(optimizedDistanceKm.toFixed(1)),
      savedKm: 0,
      updates: [],
      previousSnapshot: [],
    };
  }

  const slots = pinned.map((act) => ({ time: act.time, sortOrder: act.sortOrder }));
  const previousSnapshot: RouteSlotPatch[] = pinned.map((act) => ({
    id: act.id,
    time: act.time,
    sortOrder: act.sortOrder,
  }));
  const updates: RouteSlotPatch[] = optimized.map((act, idx) => ({
    id: act.id,
    time: slots[idx].time,
    sortOrder: slots[idx].sortOrder,
  }));

  return {
    changed: true,
    originalDistanceKm: Number(originalDistanceKm.toFixed(1)),
    optimizedDistanceKm: Number(optimizedDistanceKm.toFixed(1)),
    savedKm,
    updates,
    previousSnapshot,
  };
}
