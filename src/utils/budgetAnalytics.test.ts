import { describe, expect, it } from 'vitest';
import type { Activity, Expense } from '../types/models';
import {
  computeBudgetAnalytics,
  mapActivityCategoryToExpenseCategory,
} from './budgetAnalytics';

describe('budgetAnalytics', () => {
  it('maps activity categories to matching expense categories', () => {
    expect(mapActivityCategoryToExpenseCategory('Hotel')).toBe('Akomodasi');
    expect(mapActivityCategoryToExpenseCategory('Wisata')).toBe('Aktivitas');
    expect(mapActivityCategoryToExpenseCategory('Kuliner')).toBe('Kuliner');
  });

  it('computes schedule estimated vs actual totals, remaining budget, and daily breakdown with Pre-Trip (day 0)', () => {
    const activities: Activity[] = [
      {
        id: 10,
        tripId: 1,
        dayNumber: 1,
        sortOrder: 0,
        time: '14:00',
        title: 'Hotel Santika',
        category: 'Hotel',
        location: 'Garut',
        estimatedCost: 2000000,
        notes: '',
      },
      {
        id: 11,
        tripId: 1,
        dayNumber: 2,
        sortOrder: 0,
        time: '12:00',
        title: 'Lunch',
        category: 'Kuliner',
        location: 'Garut',
        estimatedCost: 500000,
        notes: '',
      },
    ];

    const expenses: Expense[] = [
      {
        id: 1,
        tripId: 1,
        title: 'DP Tiket Kereta',
        category: 'Transport',
        amount: 300000,
        paidByMemberId: 1,
        splitAmongMemberIds: [1, 2],
        date: '2026-12-20',
      },
      {
        id: 2,
        tripId: 1,
        title: 'Hotel Santika',
        category: 'Akomodasi',
        amount: 2100000,
        paidByMemberId: 1,
        splitAmongMemberIds: [1, 2],
        date: '2026-12-28',
        dayNumber: 1,
        activityId: 10,
      },
    ];

    const res = computeBudgetAnalytics({ budgetTarget: 3000000, daysCount: 2 }, activities, expenses, 2);

    expect(res.totalEstimated).toBe(2500000);
    expect(res.totalActual).toBe(2400000);
    expect(res.remainingBudget).toBe(600000); // target - actual
    expect(res.varianceVsEstimate).toBe(-100000); // hemat 100k vs estimasi
    expect(res.planningOverBudget).toBe(0);
    expect(res.perPersonActual).toBe(1200000);
    expect(res.perPersonEstimated).toBe(1250000);
    expect(res.actualByActivityId.get(10)).toBe(2100000);

    // Day 0 (Pra-Trip), Day 1, Day 2
    expect(res.dailyBreakdown.map((d) => d.dayNumber)).toEqual([0, 1, 2]);
    expect(res.dailyBreakdown[0]).toMatchObject({ dayNumber: 0, estimated: 0, actual: 300000 });
    expect(res.dailyBreakdown[1]).toMatchObject({ dayNumber: 1, estimated: 2000000, actual: 2100000, diff: 100000 });
    expect(res.dailyBreakdown[2]).toMatchObject({ dayNumber: 2, estimated: 500000, actual: 0, diff: -500000 });
  });
});
