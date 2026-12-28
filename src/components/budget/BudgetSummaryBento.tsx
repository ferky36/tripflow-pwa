import React from 'react';
import { Pencil, Plus } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { ExpenseCategory, Trip } from '../../types/models';
import { AppButton, AppCard, IconButton, ProgressIndicator } from '../ui';

interface CategoryStat {
  cat: ExpenseCategory;
  amount: number;
  pct: number;
}

interface BudgetSummaryBentoProps {
  trip: Trip;
  totalActual: number;
  budgetPct: number;
  expenseCount: number;
  categoryTotals: CategoryStat[];
  onEditTarget: () => void;
  onAddExpense: () => void;
}

export const BudgetSummaryBento: React.FC<BudgetSummaryBentoProps> = ({
  trip,
  totalActual,
  budgetPct,
  expenseCount,
  categoryTotals,
  onEditTarget,
  onAddExpense,
}) => {
  const { t, formatMoney, lang } = useApp();
  const remaining = Math.max(0, trip.budgetTarget - totalActual);
  const dailyAvg = trip.daysCount > 0 ? Math.round(totalActual / trip.daysCount) : totalActual;
  const isOver = budgetPct > 90;

  return (
    <div className="space-y-3">
      {/* Bento Grid: Hero + 2 Asymmetric Metric Tiles */}
      <div className="grid grid-cols-2 gap-3">
        {/* Tile 1 (Span 2): Total Actual + Target Progress */}
        <AppCard variant="elevated" className="col-span-2 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                {t('actualSpent')}
              </p>
              <p className="text-2xl font-extrabold tabular-nums-strict mt-0.5">
                {formatMoney(totalActual)}
              </p>
            </div>
            <span
              className="px-2.5 py-1 rounded-[var(--radius-sm)] text-xs font-bold shrink-0 tabular-nums-strict"
              style={{
                background: isOver ? 'var(--status-danger-soft)' : 'var(--status-success-soft)',
                color: isOver ? 'var(--status-danger)' : 'var(--status-success)',
              }}
            >
              {budgetPct}% {t('used')}
            </span>
          </div>

          <ProgressIndicator value={budgetPct} label={t('actualSpent')} />

          <div
            className="flex items-center justify-between text-xs pt-0.5"
            style={{ color: 'var(--text-muted)' }}
          >
            <div className="flex items-center gap-1.5">
              <span>
                {t('target')}:{' '}
                <strong className="tabular-nums-strict" style={{ color: 'var(--text-primary)' }}>
                  {formatMoney(trip.budgetTarget)}
                </strong>
              </span>
              <IconButton
                size="sm"
                variant="ghost"
                aria-label={t('editBudgetTarget')}
                onClick={onEditTarget}
                className="!w-7 !h-7 !min-w-[28px] !min-h-[28px]"
              >
                <Pencil className="w-3 h-3" />
              </IconButton>
            </div>
            <span className="tabular-nums-strict">
              {expenseCount} {t('transactions').toLowerCase()}
            </span>
          </div>
        </AppCard>

        {/* Tile 2: Remaining */}
        <AppCard variant="outlined" padding="sm">
          <p className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
            {t('remaining')}
          </p>
          <p
            className="text-base font-bold tabular-nums-strict mt-1 truncate"
            style={{ color: remaining > 0 ? 'var(--status-success)' : 'var(--status-danger)' }}
          >
            {formatMoney(remaining)}
          </p>
        </AppCard>

        {/* Tile 3: Daily Average */}
        <AppCard variant="outlined" padding="sm">
          <p className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
            {t('dailyAvg')}
          </p>
          <p
            className="text-base font-bold tabular-nums-strict mt-1 truncate"
            style={{ color: 'var(--text-primary)' }}
          >
            {formatMoney(dailyAvg)}
          </p>
        </AppCard>
      </div>

      {/* Category Breakdown Card */}
      <AppCard variant="outlined" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4
            className="text-xs font-bold uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            {t('byCategory')}
          </h4>
          <AppButton
            size="sm"
            variant="ghost"
            leftIcon={<Plus className="w-3.5 h-3.5" />}
            onClick={onAddExpense}
            className="!min-h-[32px] !px-2"
            style={{ color: 'var(--brand-primary)' }}
          >
            {t('addActivity')}
          </AppButton>
        </div>

        {categoryTotals.length === 0 ? (
          <p className="text-xs py-2" style={{ color: 'var(--text-muted)' }}>
            {lang === 'id' ? 'Belum ada pengeluaran dicatat.' : 'No expenses recorded yet.'}
          </p>
        ) : (
          <div className="space-y-3">
            {categoryTotals.map((c) => (
              <div key={c.cat} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold">{c.cat}</span>
                  <span className="font-bold tabular-nums-strict">
                    {formatMoney(c.amount)}{' '}
                    <span className="font-normal" style={{ color: 'var(--text-muted)' }}>
                      ({c.pct}%)
                    </span>
                  </span>
                </div>
                <ProgressIndicator value={c.pct} label={c.cat} />
              </div>
            ))}
          </div>
        )}
      </AppCard>
    </div>
  );
};
