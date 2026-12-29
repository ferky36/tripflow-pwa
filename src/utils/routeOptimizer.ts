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

const SAME_LOCATION_THRESHOLD_KM = 0.15;

type PinnedActivity = Activity & { id: number; lat: number; lng: number };

function isPinnedActivity(act: Activity): act is PinnedActivity {
  return (
    typeof act.id === 'number' &&
    typeof act.lat === 'number' &&
    typeof act.lng === 'number' &&
    Number.isFinite(act.lat) &&
    Number.isFinite(act.lng)
  );
}

function isSameDestination(
  a: { lat: number; lng: number; location?: string },
  b: { lat: number; lng: number; location?: string }
): boolean {
  if (haversineDistanceKm(a.lat, a.lng, b.lat, b.lng) <= SAME_LOCATION_THRESHOLD_KM) {
    return true;
  }
  const locA = (a.location ?? '').trim().toLowerCase();
  const locB = (b.location ?? '').trim().toLowerCase();
  return locA.length >= 4 && locA === locB;
}

function hasAdjacentSameDestination<T extends { lat: number; lng: number; location?: string }>(
  route: T[]
): boolean {
  for (let i = 0; i < route.length - 1; i++) {
    if (isSameDestination(route[i], route[i + 1])) return true;
  }
  return false;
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
 * Smart TSP solver for daily itineraries:
 * - Always keeps index 0 (start of day) fixed.
 * - Detects round-trip days (e.g. Hotel morning -> stops -> return to Hotel at night)
 *   and locks both the start AND end stop so the return stop is never placed adjacent to start.
 * - Never places two visits to the same destination consecutively when other stops exist.
 */
function solveSmartRoute<T extends { lat: number; lng: number; location?: string }>(
  stops: T[]
): T[] {
  if (stops.length <= 2) return [...stops];

  const isRoundTrip =
    stops.length >= 3 && isSameDestination(stops[0], stops[stops.length - 1]);
  const endAnchor = isRoundTrip ? stops[stops.length - 1] : null;
  const remaining = isRoundTrip ? stops.slice(1, -1) : stops.slice(1);
  const route: T[] = [stops[0]];

  while (remaining.length > 0) {
    const last = route[route.length - 1];
    // Prefer candidates that are NOT the same destination as `last`
    const nonSameIndices: number[] = [];
    for (let i = 0; i < remaining.length; i++) {
      if (!isSameDestination(last, remaining[i])) nonSameIndices.push(i);
    }
    const candidateIndices =
      nonSameIndices.length > 0
        ? nonSameIndices
        : remaining.map((_, idx) => idx);

    let bestIdx = candidateIndices[0];
    let bestScore = Infinity;
    for (const i of candidateIndices) {
      let score = haversineDistanceKm(
        last.lat,
        last.lng,
        remaining[i].lat,
        remaining[i].lng
      );
      // Avoid picking a stop that would become adjacent to the fixed endAnchor on the last step
      if (
        endAnchor &&
        remaining.length === 1 &&
        isSameDestination(remaining[i], endAnchor)
      ) {
        score += 1000;
      }
      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    route.push(remaining.splice(bestIdx, 1)[0]);
  }

  if (endAnchor) {
    route.push(endAnchor);
  }

  // 2-Opt refinement keeping route[0] (and endAnchor if round-trip) fixed,
  // while rejecting any swap that creates adjacent visits to the same destination.
  const maxSwapIndex = endAnchor ? route.length - 2 : route.length - 1;
  const allowAdjacentRepeat = hasAdjacentSameDestination(route);

  let improved = true;
  let guard = 0;
  while (improved && guard < 40) {
    improved = false;
    guard += 1;
    for (let i = 1; i < maxSwapIndex; i++) {
      for (let k = i + 1; k <= maxSwapIndex; k++) {
        const candidate = [
          ...route.slice(0, i),
          ...route.slice(i, k + 1).reverse(),
          ...route.slice(k + 1),
        ];
        if (!allowAdjacentRepeat && hasAdjacentSameDestination(candidate)) {
          continue;
        }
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
 * the first pinned stop (and return-to-origin stop for round trips), avoiding adjacent
 * repeat visits to the same destination, and reassigning original chronological time slots.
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
  const optimized = solveSmartRoute(pinned);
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
