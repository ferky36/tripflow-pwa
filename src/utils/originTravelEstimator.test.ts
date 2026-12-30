import { describe, expect, it } from 'vitest';
import { estimateOriginTravelOffline } from './originTravelEstimator';
import { computeBudgetBreakdown, estimateBudgetTarget } from './offlineGenerator';

describe('originTravelEstimator', () => {
  it('returns null when origin is empty or too short', () => {
    expect(estimateOriginTravelOffline('', 'Bandung', 2, 'car')).toBeNull();
    expect(estimateOriginTravelOffline('A', 'Bandung', 2, 'car')).toBeNull();
  });

  it('returns zero cost when origin matches destination', () => {
    const res = estimateOriginTravelOffline('Bandung', 'bandung', 2, 'car', 'id');
    expect(res).not.toBeNull();
    expect(res?.totalCost).toBe(0);
    expect(res?.tollCost).toBe(0);
    expect(res?.fuelCost).toBe(0);
  });

  it('estimates round-trip toll and fuel for private car road trips', () => {
    const res = estimateOriginTravelOffline('Jakarta', 'Bandung', 2, 'car', 'id');
    expect(res).not.toBeNull();
    expect(res?.mode).toBe('car');
    expect(res?.tollCost).toBeGreaterThan(0);
    expect(res?.fuelCost).toBeGreaterThan(0);
    expect(res?.ticketCost).toBe(0);
    expect(res?.totalCost).toBe((res?.tollCost ?? 0) + (res?.fuelCost ?? 0));
  });

  it('estimates round-trip tickets for public transport or long-haul cross-island trips', () => {
    const publicTrip = estimateOriginTravelOffline('Jakarta', 'Yogyakarta', 3, 'public', 'id');
    expect(publicTrip).not.toBeNull();
    expect(publicTrip?.ticketCost).toBeGreaterThan(0);
    expect(publicTrip?.tollCost).toBe(0);

    const longHaulCar = estimateOriginTravelOffline('Jakarta', 'Bali', 2, 'car', 'id');
    expect(longHaulCar).not.toBeNull();
    expect(longHaulCar?.ticketCost).toBeGreaterThan(0);
  });

  it('includes originTravel cost in total budget target calculation', () => {
    const baseTarget = estimateBudgetTarget([], 3, 'Eksplorasi & Kuliner', 2, 0);
    const withTollFuel = estimateBudgetTarget([], 3, 'Eksplorasi & Kuliner', 2, 500000);
    const breakdown = computeBudgetBreakdown([], 3, 2, 'Eksplorasi & Kuliner', 500000);

    expect(breakdown.originTravel).toBe(500000);
    expect(withTollFuel).toBeGreaterThanOrEqual(baseTarget + 400000);
  });
});
