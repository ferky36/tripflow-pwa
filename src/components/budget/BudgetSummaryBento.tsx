import React from 'react';
import { AlertTriangle, CalendarDays, Pencil, Plus } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { ExpenseCategory, Trip } from '../../types/models';
import type { BudgetAnalytics } from '../../utils/budgetAnalytics';
import { AppButton, AppCard, ProgressIndicator } from '../ui';

interface CategoryStat {
  cat: ExpenseCategory;
  amount: number;
  pct: number;
}

interface BudgetSummaryBentoProps {
  trip: Trip;
  analytics: BudgetAnalytics;
  expenseCount: number;
  memberCount: number;
  categoryTotals: CategoryStat[];
  onEditTarget: () => void;
  onAddExpense: (dayNumber?: number) => void;
  onSelectDayTransactions: (dayNumber: number) => void;
}

export const BudgetSummaryBento: React.FC<BudgetSummaryBentoProps> = ({
  trip,
  analytics,
  expenseCount,
  memberCount,
  categoryTotals,
  onEditTarget,
  onAddExpense,
  onSelectDayTransactions,
}) => {
  const { t, formatMoney, lang } = useApp();
  const {
    totalActual,
    totalEstimated,
    remainingBudget,
    budgetPct,
    varianceVsEstimate,
    planningOverBudget,
    dailyAvgActual,
    perPersonActual,
    dailyBreakdown,
  } = analytics;

  const isOverTarget = remainingBudget < 0;
  const isNearLimit = budgetPct > 90 || isOverTarget;
  const isOverEstimate = varianceVsEstimate > 0;
  const isGroupTrip = memberCount > 1;

  const estimateHelperText = (() => {
    if (totalEstimated === 0) {
      return lang === 'id' ? 'Belum ada estimasi di Jadwal' : 'No estimates in Schedule';
    }
    if (totalActual === 0) {
      return lang === 'id' ? 'Belum ada pengeluaran dicatat' : 'No expenses logged yet';
    }
    if (isOverEstimate) {
      return lang === 'id'
        ? `Aktual +${formatMoney(varianceVsEstimate)} di atas rencana`
        : `Actual +${formatMoney(varianceVsEstimate)} over plan`;
    }
    if (varianceVsEstimate === 0) {
      return lang === 'id' ? 'Pas sesuai rencana jadwal' : 'Matches schedule plan';
    }
    return lang === 'id'
      ? `Aktual ${formatMoney(Math.abs(varianceVsEstimate))} di bawah rencana`
      : `Actual ${formatMoney(Math.abs(varianceVsEstimate))} under plan`;
  })();

  return (
    <div className="space-y-3">
      {/* Hero Budget Progress Card */}
      <AppCard variant="elevated" className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              {t('actualSpent')}
            </p>
            <p className="text-2xl font-extrabold tabular-nums-strict mt-0.5 truncate">
              {formatMoney(totalActual)}
            </p>
          </div>
          <span
            className="px-2.5 py-1 rounded-[var(--radius-sm)] text-xs font-bold shrink-0 tabular-nums-strict"
            style={{
              background: isNearLimit ? 'var(--status-danger-soft)' : 'var(--status-success-soft)',
              color: isNearLimit ? 'var(--status-danger)' : 'var(--status-success)',
            }}
          >
            {budgetPct}% {t('used')}
          </span>
        </div>

        <ProgressIndicator value={Math.min(100, budgetPct)} label={t('actualSpent')} />

        {/* Clear 2-Column Footer: Remaining Budget vs Editable Target */}
        <div
          className="grid grid-cols-2 gap-3 pt-2.5 border-t"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="min-w-0">
            <p className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
              {isOverTarget
                ? lang === 'id'
                  ? 'Melebihi Target'
                  : 'Over Target'
                : t('remaining')}
            </p>
            <p
              className="text-sm font-bold tabular-nums-strict mt-0.5 truncate"
              style={{ color: isOverTarget ? 'var(--status-danger)' : 'var(--status-success)' }}
            >
              {isOverTarget
                ? `-${formatMoney(Math.abs(remainingBudget))}`
                : formatMoney(remainingBudget)}
            </p>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
              {expenseCount} {t('transactions').toLowerCase()}
            </p>
          </div>

          <div className="min-w-0 flex flex-col items-end text-right">
            <p className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
              {t('target')}
            </p>
            <p
              className="text-sm font-bold tabular-nums-strict mt-0.5 truncate max-w-full"
              style={{ color: 'var(--text-primary)' }}
            >
              {formatMoney(trip.budgetTarget)}
            </p>
            <button
              type="button"
              onClick={onEditTarget}
              className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] text-[11px] font-semibold cursor-pointer hover:opacity-85 focus-ring-visible"
              style={{
                background: 'var(--brand-primary-soft)',
                color: 'var(--brand-primary)',
              }}
            >
              <Pencil className="w-3 h-3" aria-hidden="true" />
              <span>{lang === 'id' ? 'Ubah Target' : 'Edit Target'}</span>
            </button>
          </div>
        </div>

        {planningOverBudget > 0 && (
          <div
            className="rounded-[var(--radius-md)] px-2.5 py-2 flex items-center gap-2 text-[11px] font-medium"
            style={{ background: 'var(--status-danger-soft)', color: 'var(--status-danger)' }}
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              {lang === 'id'
                ? `Rencana di Jadwal melebihi target sebesar ${formatMoney(planningOverBudget)}`
                : `Schedule plan exceeds target by ${formatMoney(planningOverBudget)}`}
            </span>
          </div>
        )}
      </AppCard>

      {/* Primary CTA: Always visible at the top of Budget Summary */}
      <AppButton
        fullWidth
        leftIcon={<Plus className="w-4 h-4" />}
        onClick={() => onAddExpense()}
      >
        {t('newExpense')}
      </AppButton>

      {/* 2 Concise Insight Tiles (No confusing duplicate metrics) */}
      <div className="grid grid-cols-2 gap-3">
        <AppCard variant="outlined" padding="sm">
          <p className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
            {isGroupTrip
              ? lang === 'id'
                ? `Aktual / Orang (${memberCount})`
                : `Actual / Person (${memberCount})`
              : t('dailyAvg')}
          </p>
          <p
            className="text-base font-bold tabular-nums-strict mt-1 truncate"
            style={{ color: 'var(--text-primary)' }}
          >
            {formatMoney(isGroupTrip ? perPersonActual : dailyAvgActual)}
          </p>
          <p className="text-[11px] mt-0.5 truncate tabular-nums-strict" style={{ color: 'var(--text-muted)' }}>
            {isGroupTrip
              ? `${formatMoney(dailyAvgActual)}/${lang === 'id' ? 'hari' : 'day'}`
              : `${Math.max(1, trip.daysCount)} ${t('days').toLowerCase()}`}
          </p>
        </AppCard>

        <AppCard variant="outlined" padding="sm">
          <p className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
            {lang === 'id' ? 'Rencana di Jadwal' : 'Schedule Estimate'}
          </p>
          <p
            className="text-base font-bold tabular-nums-strict mt-1 truncate"
            style={{ color: 'var(--brand-primary)' }}
          >
            {formatMoney(totalEstimated)}
          </p>
          <p
            className="text-[11px] mt-0.5 truncate"
            style={{
              color:
                totalActual > 0 && totalEstimated > 0
                  ? isOverEstimate
                    ? 'var(--status-danger)'
                    : 'var(--status-success)'
                  : 'var(--text-muted)',
            }}
          >
            {estimateHelperText}
          </p>
        </AppCard>
      </div>

      {/* Daily Estimated vs Actual Breakdown Card */}
      <AppCard variant="outlined" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <CalendarDays className="w-3.5 h-3.5" style={{ color: 'var(--brand-primary)' }} aria-hidden="true" />
            <h4
              className="text-xs font-bold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              {lang === 'id' ? 'Pengeluaran per Hari' : 'Spending by Day'}
            </h4>
          </div>
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {lang === 'id' ? 'Ketuk hari untuk detail' : 'Tap day for details'}
          </span>
        </div>

        <div className="space-y-2.5">
          {dailyBreakdown.map((row) => {
            const isPreTrip = row.dayNumber === 0;
            const dayTitle = isPreTrip
              ? lang === 'id'
                ? 'Umum / Pra-Trip'
                : 'General / Pre-Trip'
              : `${t('dayLabel')} ${row.dayNumber}`;
            const rowPct =
              row.estimated > 0
                ? Math.min(100, Math.round((row.actual / row.estimated) * 100))
                : row.actual > 0
                  ? 100
                  : 0;
            const rowOver = row.estimated > 0 && row.actual > row.estimated;

            return (
              <div
                key={row.dayNumber}
                onClick={() => onSelectDayTransactions(row.dayNumber)}
                className="rounded-[var(--radius-md)] p-2.5 border space-y-1.5 cursor-pointer transition-all active:scale-[0.99] hover:opacity-90"
                style={{
                  background: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                      {dayTitle}
                    </span>
                    {!isPreTrip && row.estimated > 0 && row.actual > 0 && (
                      <span
                        className="text-[10px] font-semibold px-1.5 py-0.5 rounded-[var(--radius-sm)] shrink-0 tabular-nums-strict"
                        style={{
                          background: rowOver ? 'var(--status-danger-soft)' : 'var(--status-success-soft)',
                          color: rowOver ? 'var(--status-danger)' : 'var(--status-success)',
                        }}
                      >
                        {rowOver
                          ? `+${formatMoney(row.diff)}`
                          : row.diff === 0
                            ? lang === 'id'
                              ? 'Pas'
                              : 'On plan'
                            : `-${formatMoney(Math.abs(row.diff))}`}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAddExpense(row.dayNumber);
                    }}
                    aria-label={`${lang === 'id' ? 'Tambah biaya' : 'Add expense'} ${dayTitle}`}
                    className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer focus-ring-visible"
                    style={{
                      background: 'var(--bg-surface)',
                      color: 'var(--brand-primary)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                <div className="flex items-center justify-between text-[11px] tabular-nums-strict">
                  <span style={{ color: 'var(--text-muted)' }}>
                    {lang === 'id' ? 'Aktual' : 'Actual'}:{' '}
                    <strong style={{ color: 'var(--text-primary)' }}>{formatMoney(row.actual)}</strong>
                  </span>
                  {!isPreTrip && (
                    <span style={{ color: 'var(--text-muted)' }}>
                      {lang === 'id' ? 'Rencana' : 'Est.'}:{' '}
                      <strong style={{ color: 'var(--text-secondary)' }}>{formatMoney(row.estimated)}</strong>
                    </span>
                  )}
                </div>

                {!isPreTrip && (row.estimated > 0 || row.actual > 0) && (
                  <ProgressIndicator value={rowPct} label={dayTitle} />
                )}
              </div>
            );
          })}
        </div>
      </AppCard>

      {/* Category Breakdown Card */}
      <AppCard variant="outlined" className="space-y-3">
        <h4
          className="text-xs font-bold uppercase tracking-wider"
          style={{ color: 'var(--text-muted)' }}
        >
          {t('byCategory')}
        </h4>

        {categoryTotals.length === 0 ? (
          <p className="text-xs py-1" style={{ color: 'var(--text-muted)' }}>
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

