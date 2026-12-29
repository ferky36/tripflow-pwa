import { describe, expect, it } from 'vitest';
import type { Activity } from '../types/models';
import { optimizeDayRouteOrder } from './routeOptimizer';

function makeAct(
  id: number,
  time: string,
  sortOrder: number,
  lat: number,
  lng: number
): Activity {
  return {
    id,
    tripId: 1,
    dayNumber: 1,
    sortOrder,
    time,
    title: `Spot ${id}`,
    category: 'Wisata',
    location: `Loc ${id}`,
    lat,
    lng,
    estimatedCost: 0,
    notes: '',
  };
}

describe('routeOptimizer', () => {
  it('reorders zig-zag stops into shorter route while keeping start stop fixed and preserving time slots', () => {
    // Zig-zag: Start (0,0) -> Far (0, 0.2) -> Near (0, 0.05) -> Mid (0, 0.1)
    const acts = [
      makeAct(1, '09:00', 0, -7.2, 107.8),
      makeAct(2, '11:00', 1, -7.2, 108.0),
      makeAct(3, '13:00', 2, -7.2, 107.85),
      makeAct(4, '15:00', 3, -7.2, 107.92),
    ];

    const res = optimizeDayRouteOrder(acts);
    expect(res.changed).toBe(true);
    expect(res.savedKm).toBeGreaterThan(5);
    expect(res.updates.map((u) => u.id)).toEqual([1, 3, 4, 2]);
    expect(res.updates.map((u) => u.time)).toEqual(['09:00', '11:00', '13:00', '15:00']);
    expect(res.previousSnapshot.map((s) => s.id)).toEqual([1, 2, 3, 4]);
  });

  it('returns changed=false when fewer than 3 pinned stops or already optimal', () => {
    const twoStops = [
      makeAct(1, '09:00', 0, -7.2, 107.8),
      makeAct(2, '11:00', 1, -7.2, 107.9),
    ];
    expect(optimizeDayRouteOrder(twoStops).changed).toBe(false);

    const alreadyOptimal = [
      makeAct(1, '09:00', 0, -7.2, 107.8),
      makeAct(2, '11:00', 1, -7.2, 107.85),
      makeAct(3, '13:00', 2, -7.2, 107.95),
    ];
    expect(optimizeDayRouteOrder(alreadyOptimal).changed).toBe(false);
  });

  it('preserves round-trip origin & return stop (e.g. Hotel morning -> stops -> Hotel night) without placing them adjacent', () => {
    // Hotel (1) -> Far (2) -> Near (3) -> Mid (4) -> Back to Hotel (5)
    const acts = [
      makeAct(1, '08:00', 0, -7.2, 107.8),
      makeAct(2, '10:00', 1, -7.2, 108.05),
      makeAct(3, '13:00', 2, -7.2, 107.86),
      makeAct(4, '15:00', 3, -7.2, 107.95),
      makeAct(5, '19:00', 4, -7.2, 107.8), // Same Hotel coordinates!
    ];

    const res = optimizeDayRouteOrder(acts);
    expect(res.changed).toBe(true);
    const ids = res.updates.map((u) => u.id);
    // Hotel stays first and last — NEVER adjacent [1, 5, ...]
    expect(ids[0]).toBe(1);
    expect(ids[ids.length - 1]).toBe(5);
    expect(ids).toEqual([1, 3, 4, 2, 5]);
  });

  it('never places mid-day repeat visits to the same destination back-to-back', () => {
    // Hotel (1) -> Far spot (2) -> Back to Hotel rest (3) -> Dinner spot (4)
    const acts = [
      makeAct(1, '08:00', 0, -7.2, 107.8),
      makeAct(2, '10:00', 1, -7.2, 108.05),
      makeAct(3, '14:00', 2, -7.2, 107.8), // Same Hotel
      makeAct(4, '19:00', 3, -7.2, 107.85),
    ];

    const res = optimizeDayRouteOrder(acts);
    const finalIds = res.changed ? res.updates.map((u) => u.id) : acts.map((a) => a.id);
    const idx1 = finalIds.indexOf(1);
    const idx3 = finalIds.indexOf(3);
    expect(Math.abs(idx1 - idx3)).toBeGreaterThan(1);
  });
});
