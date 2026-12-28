import type { Activity, ActivityCategory, Expense, ExpenseCategory, Trip } from '../types/models';

export interface DailyBudgetStat {
  /** 0 = Umum / Pra-Trip, 1..N = Hari ke-N */
  dayNumber: number;
  estimated: number;
  actual: number;
  /** actual - estimated (negative = under estimate / saving, positive = over estimate) */
  diff: number;
  activityCount: number;
  expenseCount: number;
}

export interface BudgetAnalytics {
  targetBudget: number;
  totalEstimated: number;
  totalActual: number;
  /** targetBudget - totalActual (negative means over budget) */
  remainingBudget: number;
  budgetPct: number;
  /** totalActual - totalEstimated */
  varianceVsEstimate: number;
  variancePct: number | null;
  /** > 0 when planned schedule exceeds targetBudget */
  planningOverBudget: number;
  dailyAvgActual: number;
  dailyAvgEstimated: number;
  perPersonActual: number;
  perPersonEstimated: number;
  dailyBreakdown: DailyBudgetStat[];
  actualByActivityId: Map<number, number>;
}

export function mapActivityCategoryToExpenseCategory(cat: ActivityCategory): ExpenseCategory {
  switch (cat) {
    case 'Hotel':
      return 'Akomodasi';
    case 'Kuliner':
      return 'Kuliner';
    case 'Transport':
      return 'Transport';
    case 'Wisata':
      return 'Aktivitas';
    case 'Belanja':
      return 'Belanja';
    default:
      return 'Lainnya';
  }
}

export function computeBudgetAnalytics(
  trip: Pick<Trip, 'budgetTarget' | 'daysCount'>,
  activities: Activity[],
  expenses: Expense[],
  memberCount: number
): BudgetAnalytics {
  const safeDays = Math.max(1, trip.daysCount || 1);
  const safeMembers = Math.max(1, memberCount || 1);

  const totalEstimated = activities.reduce((sum, a) => sum + Math.max(0, a.estimatedCost || 0), 0);
  const totalActual = expenses.reduce((sum, e) => sum + Math.max(0, e.amount || 0), 0);
  const remainingBudget = trip.budgetTarget - totalActual;
  const budgetPct =
    trip.budgetTarget > 0 ? Math.min(999, Math.round((totalActual / trip.budgetTarget) * 100)) : 0;

  const varianceVsEstimate = totalActual - totalEstimated;
  const variancePct =
    totalEstimated > 0 ? Math.round((varianceVsEstimate / totalEstimated) * 100) : null;
  const planningOverBudget =
    trip.budgetTarget > 0 ? Math.max(0, totalEstimated - trip.budgetTarget) : 0;

  const dailyAvgActual = Math.round(totalActual / safeDays);
  const dailyAvgEstimated = Math.round(totalEstimated / safeDays);
  const perPersonActual = Math.round(totalActual / safeMembers);
  const perPersonEstimated = Math.round(totalEstimated / safeMembers);

  const dayMap = new Map<number, DailyBudgetStat>();
  for (let d = 1; d <= safeDays; d++) {
    dayMap.set(d, {
      dayNumber: d,
      estimated: 0,
      actual: 0,
      diff: 0,
      activityCount: 0,
      expenseCount: 0,
    });
  }

  for (const act of activities) {
    const d = Math.max(1, act.dayNumber || 1);
    const entry =
      dayMap.get(d) ?? {
        dayNumber: d,
        estimated: 0,
        actual: 0,
        diff: 0,
        activityCount: 0,
        expenseCount: 0,
      };
    entry.estimated += Math.max(0, act.estimatedCost || 0);
    entry.activityCount += 1;
    dayMap.set(d, entry);
  }

  const actualByActivityId = new Map<number, number>();
  for (const exp of expenses) {
    const d = typeof exp.dayNumber === 'number' && exp.dayNumber >= 1 ? exp.dayNumber : 0;
    const entry =
      dayMap.get(d) ?? {
        dayNumber: d,
        estimated: 0,
        actual: 0,
        diff: 0,
        activityCount: 0,
        expenseCount: 0,
      };
    entry.actual += Math.max(0, exp.amount || 0);
    entry.expenseCount += 1;
    dayMap.set(d, entry);

    if (typeof exp.activityId === 'number') {
      actualByActivityId.set(
        exp.activityId,
        (actualByActivityId.get(exp.activityId) ?? 0) + Math.max(0, exp.amount || 0)
      );
    }
  }

  const dailyBreakdown = Array.from(dayMap.values())
    .map((row) => ({ ...row, diff: row.actual - row.estimated }))
    .sort((a, b) => a.dayNumber - b.dayNumber);

  return {
    targetBudget: trip.budgetTarget,
    totalEstimated,
    totalActual,
    remainingBudget,
    budgetPct,
    varianceVsEstimate,
    variancePct,
    planningOverBudget,
    dailyAvgActual,
    dailyAvgEstimated,
    perPersonActual,
    perPersonEstimated,
    dailyBreakdown,
    actualByActivityId,
  };
}
