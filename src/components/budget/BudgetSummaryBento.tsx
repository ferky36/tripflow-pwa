import React from 'react';
import { AlertTriangle, CalendarDays, Pencil, Plus } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { ExpenseCategory, Trip } from '../../types/models';
import type { BudgetAnalytics } from '../../utils/budgetAnalytics';
import { AppButton, AppCard, IconButton, ProgressIndicator } from '../ui';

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
    variancePct,
    planningOverBudget,
    dailyAvgActual,
    dailyAvgEstimated,
    perPersonActual,
    perPersonEstimated,
    dailyBreakdown,
  } = analytics;

  const isOverTarget = remainingBudget < 0;
  const isNearLimit = budgetPct > 90 || isOverTarget;
  const isOverEstimate = varianceVsEstimate > 0;

  return (
    <div className="space-y-3">
      {/* Bento Grid: Hero + 4 Informative Metric Tiles */}
      <div className="grid grid-cols-2 gap-3">
        {/* Tile 1 (Span 2): Hero Actual Spent + Target vs Schedule Estimated */}
        <AppCard variant="elevated" className="col-span-2 space-y-3">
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

          {/* 3-Pillar Strip: Target Budget | Estimasi Jadwal | Transaksi */}
          <div
            className="grid grid-cols-2 gap-2 pt-2 border-t text-xs"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1" style={{ color: 'var(--text-muted)' }}>
                <span>{t('target')}</span>
                <IconButton
                  size="sm"
                  variant="ghost"
                  aria-label={t('editBudgetTarget')}
                  onClick={onEditTarget}
                  className="!w-6 !h-6 !min-w-[24px] !min-h-[24px]"
                >
                  <Pencil className="w-3 h-3" />
                </IconButton>
              </div>
              <p className="font-bold tabular-nums-strict truncate" style={{ color: 'var(--text-primary)' }}>
                {formatMoney(trip.budgetTarget)}
              </p>
            </div>
            <div className="min-w-0 text-right">
              <p style={{ color: 'var(--text-muted)' }}>
                {lang === 'id' ? 'Estimasi Jadwal' : 'Schedule Est.'}
              </p>
              <p className="font-bold tabular-nums-strict truncate" style={{ color: 'var(--brand-primary)' }}>
                {formatMoney(totalEstimated)}
              </p>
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
                  ? `Estimasi jadwal melebihi target sebesar ${formatMoney(planningOverBudget)}`
                  : `Schedule estimate exceeds target by ${formatMoney(planningOverBudget)}`}
              </span>
            </div>
          )}
        </AppCard>

        {/* Tile 2: Remaining Budget (Target - Actual) */}
        <AppCard variant="outlined" padding="sm">
          <p className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
            {isOverTarget
              ? lang === 'id'
                ? 'Melebihi Target'
                : 'Over Target'
              : t('remaining')}
          </p>
          <p
            className="text-base font-bold tabular-nums-strict mt-1 truncate"
            style={{ color: isOverTarget ? 'var(--status-danger)' : 'var(--status-success)' }}
          >
            {isOverTarget ? `-${formatMoney(Math.abs(remainingBudget))}` : formatMoney(remainingBudget)}
          </p>
          <p className="text-[10px] mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
            {expenseCount} {t('transactions').toLowerCase()}
          </p>
        </AppCard>

        {/* Tile 3: Variance vs Schedule Estimate (Actual - Estimated) */}
        <AppCard variant="outlined" padding="sm">
          <p className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
            {lang === 'id' ? 'vs Estimasi Jadwal' : 'vs Schedule Est.'}
          </p>
          <p
            className="text-base font-bold tabular-nums-strict mt-1 truncate"
            style={{
              color:
                totalEstimated === 0
                  ? 'var(--text-secondary)'
                  : isOverEstimate
                    ? 'var(--status-danger)'
                    : 'var(--status-success)',
            }}
          >
            {totalEstimated === 0
              ? '-'
              : isOverEstimate
                ? `+${formatMoney(varianceVsEstimate)}`
                : `-${formatMoney(Math.abs(varianceVsEstimate))}`}
          </p>
          <p className="text-[10px] mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
            {totalEstimated === 0
              ? lang === 'id'
                ? 'Belum ada estimasi'
                : 'No estimate yet'
              : isOverEstimate
                ? lang === 'id'
                  ? `Di atas est. (${variancePct !== null ? `+${variancePct}%` : ''})`
                  : `Over est. (${variancePct !== null ? `+${variancePct}%` : ''})`
                : lang === 'id'
                  ? `Hemat (${variancePct !== null ? `${variancePct}%` : '0%'})`
                  : `Under est. (${variancePct !== null ? `${variancePct}%` : '0%'})`}
          </p>
        </AppCard>

        {/* Tile 4: Daily Average */}
        <AppCard variant="outlined" padding="sm">
          <p className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
            {t('dailyAvg')}
          </p>
          <p
            className="text-base font-bold tabular-nums-strict mt-1 truncate"
            style={{ color: 'var(--text-primary)' }}
          >
            {formatMoney(dailyAvgActual)}
          </p>
          <p className="text-[10px] mt-0.5 truncate tabular-nums-strict" style={{ color: 'var(--text-muted)' }}>
            Est. {formatMoney(dailyAvgEstimated)}/{lang === 'id' ? 'hari' : 'day'}
          </p>
        </AppCard>

        {/* Tile 5: Per Person */}
        <AppCard variant="outlined" padding="sm">
          <p className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
            {lang === 'id' ? `Biaya / Orang (${Math.max(1, memberCount)})` : `Per Person (${Math.max(1, memberCount)})`}
          </p>
          <p
            className="text-base font-bold tabular-nums-strict mt-1 truncate"
            style={{ color: 'var(--text-primary)' }}
          >
            {formatMoney(perPersonActual)}
          </p>
          <p className="text-[10px] mt-0.5 truncate tabular-nums-strict" style={{ color: 'var(--text-muted)' }}>
            Est. {formatMoney(perPersonEstimated)}/{lang === 'id' ? 'org' : 'pax'}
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
              {lang === 'id' ? 'Estimasi vs Aktual per Hari' : 'Daily Estimate vs Actual'}
            </h4>
          </div>
          <AppButton
            size="sm"
            variant="ghost"
            leftIcon={<Plus className="w-3.5 h-3.5" />}
            onClick={() => onAddExpense()}
            className="!min-h-[30px] !px-2"
            style={{ color: 'var(--brand-primary)' }}
          >
            {lang === 'id' ? 'Catat' : 'Log'}
          </AppButton>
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
                className="rounded-[var(--radius-md)] p-2.5 border space-y-1.5 cursor-pointer transition-colors hover:opacity-90"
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
                    className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                    style={{
                      background: 'var(--bg-surface)',
                      color: 'var(--brand-primary)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <Plus className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>

                <div className="flex items-center justify-between text-[11px] tabular-nums-strict">
                  <span style={{ color: 'var(--text-muted)' }}>
                    {lang === 'id' ? 'Aktual' : 'Actual'}:{' '}
                    <strong style={{ color: 'var(--text-primary)' }}>{formatMoney(row.actual)}</strong>
                  </span>
                  {!isPreTrip && (
                    <span style={{ color: 'var(--text-muted)' }}>
                      Est.: <strong style={{ color: 'var(--text-secondary)' }}>{formatMoney(row.estimated)}</strong>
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
            onClick={() => onAddExpense()}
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
