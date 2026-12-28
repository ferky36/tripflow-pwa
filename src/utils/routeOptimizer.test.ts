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
});
