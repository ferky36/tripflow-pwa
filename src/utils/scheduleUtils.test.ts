import { describe, expect, it } from 'vitest';
import {
  computeChronologicalOrder,
  computeSwapWithTime,
  hasTimeConflict,
} from './scheduleUtils';
import type { Activity } from '../types/models';

const sampleDay: Activity[] = [
  {
    id: 1,
    tripId: 1,
    dayNumber: 1,
    sortOrder: 0,
    time: '10:00',
    title: 'Garland Barnville',
    category: 'Wisata',
    location: 'Garut',
    estimatedCost: 0,
    notes: '',
  },
  {
    id: 2,
    tripId: 1,
    dayNumber: 1,
    sortOrder: 1,
    time: '14:00',
    title: 'Hotel Santika',
    category: 'Hotel',
    location: 'Garut',
    estimatedCost: 0,
    notes: '',
  },
];

describe('scheduleUtils', () => {
  it('swaps both time and sortOrder when moving an activity down/up', () => {
    const updates = computeSwapWithTime(sampleDay, 0, 1);
    expect(updates).toEqual([
      { id: 1, time: '14:00', sortOrder: 1 },
      { id: 2, time: '10:00', sortOrder: 0 },
    ]);
  });

  it('returns null when swap is out of bounds', () => {
    expect(computeSwapWithTime(sampleDay, 0, -1)).toBeNull();
    expect(computeSwapWithTime(sampleDay, 1, 1)).toBeNull();
  });

  it('sorts activities chronologically by time and normalizes sortOrder', () => {
    const unsorted: Activity[] = [
      { ...sampleDay[1], sortOrder: 0 }, // 14:00
      { ...sampleDay[0], sortOrder: 1 }, // 10:00
    ];
    expect(computeChronologicalOrder(unsorted)).toEqual([
      { id: 1, sortOrder: 0 },
      { id: 2, sortOrder: 1 },
    ]);
  });

  it('detects exact time conflicts while ignoring excluded activity id', () => {
    expect(hasTimeConflict(sampleDay, '10:00')).toBe(true);
    expect(hasTimeConflict(sampleDay, '10:00', 1)).toBe(false);
    expect(hasTimeConflict(sampleDay, '12:00')).toBe(false);
  });
});
