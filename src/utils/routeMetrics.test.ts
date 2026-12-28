import { describe, expect, it } from 'vitest';
import {
  calibrateRoadDurationMin,
  estimateLegHaversine,
  formatLegMetric,
  getDayColor,
  haversineDistanceKm,
} from './routeMetrics';

describe('routeMetrics', () => {
  it('calculates realistic Haversine distance between Ngurah Rai and Ubud', () => {
    const km = haversineDistanceKm(-8.7467, 115.1667, -8.5236, 115.2768);
    expect(km).toBeGreaterThan(24);
    expect(km).toBeLessThan(32);
  });

  it('estimates road leg metric and returns null if coordinates missing', () => {
    const leg = estimateLegHaversine(
      { id: 1, lat: -8.7467, lng: 115.1667 },
      { id: 2, lat: -8.5236, lng: 115.2768 }
    );
    expect(leg).not.toBeNull();
    expect(leg!.source).toBe('estimate');
    expect(leg!.distanceKm).toBeGreaterThan(30);
    expect(leg!.durationMin).toBeGreaterThan(50);

    expect(estimateLegHaversine({ id: 1 }, { id: 2, lat: -8.5, lng: 115.2 })).toBeNull();
  });

  it('formats OSRM and estimated leg metrics in ID and EN', () => {
    expect(
      formatLegMetric({ distanceKm: 6.4, durationMin: 15, source: 'osrm' }, 'id')
    ).toBe('6,4 km • 15 mnt');
    expect(
      formatLegMetric({ distanceKm: 36.2, durationMin: 75, source: 'estimate' }, 'en')
    ).toBe('~36.2 km • ~1h 15m');
  });

  it('assigns distinct colors per day and wraps safely', () => {
    expect(getDayColor(1)).not.toBe(getDayColor(2));
    expect(getDayColor(7)).toBe(getDayColor(1));
  });

  it('calibrates free-flow OSRM duration to realistic urban driving time', () => {
    // 10.2 km with 12 min raw OSRM should calibrate closer to ~26 min urban driving
    const calibrated = calibrateRoadDurationMin(10.2, 12);
    expect(calibrated).toBeGreaterThanOrEqual(24);
    expect(calibrated).toBeLessThanOrEqual(32);
  });
});
