import React, { useMemo, useState } from 'react';
import { m } from 'motion/react';
import { useLiveQuery } from 'dexie-react-hooks';
import { getStaggerTransition } from '../motion/presets';
import { ChevronRight, Plus, Receipt, RefreshCw, SlidersHorizontal } from 'lucide-react';
import { db } from '../db/database';
import { useApp } from '../context/AppContext';
import type { CurrencyCode, Expense, ExpenseCategory, Trip } from '../types/models';
import { calculateSplitBill } from '../utils/splitBill';
import { triggerHapticLight } from '../platform/safeArea';
import { BottomSheet } from '../components/BottomSheet';
import {
  AppButton,
  AppModal,
  CurrencyInput,
  EmptyState,
  FormField,
  SegmentedControl,
  Snackbar,
} from '../components/ui';
import { BudgetSummaryBento } from '../components/budget/BudgetSummaryBento';
import {
  ExpenseFormSheet,
  type ExpenseInitialDraft,
  type ExpenseSubmitPayload,
} from '../components/budget/ExpenseFormSheet';
import { MembersSheet } from '../components/budget/MembersSheet';
import { SplitBillSection } from '../components/budget/SplitBillSection';
import { computeBudgetAnalytics } from '../utils/budgetAnalytics';

const CURRENCIES: CurrencyCode[] = ['IDR', 'USD', 'JPY', 'SGD', 'EUR', 'MYR', 'THB'];

interface BudgetPageProps {
  trip: Trip;
}

export const BudgetPage: React.FC<BudgetPageProps> = ({ trip }) => {
  const {
    t,
    currency,
    setCurrency,
    rates,
    ratesUpdatedAt,
    ratesRefreshing,
    refreshLiveRates,
    updateRate,
    formatMoney,
    showToast,
    lang,
  } = useApp();
  const [subTab, setSubTab] = useState<'summary' | 'expenses' | 'split'>('summary');
  const [txDayFilter, setTxDayFilter] = useState<number>(-1); // -1 = all, 0 = pre-trip/general, 1..N = day

  const [expenseSheetOpen, setExpenseSheetOpen] = useState(false);
  const [expenseSession, setExpenseSession] = useState(0);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [expenseDraft, setExpenseDraft] = useState<ExpenseInitialDraft | null>(null);
  const [membersSheetOpen, setMembersSheetOpen] = useState(false);
  const [ratesSheetOpen, setRatesSheetOpen] = useState(false);

  const [targetModalOpen, setTargetModalOpen] = useState(false);
  const [targetInput, setTargetInput] = useState(String(trip.budgetTarget));
  const [deletedUndoExpense, setDeletedUndoExpense] = useState<Expense | null>(null);

  const membersQuery = useLiveQuery(async () => {
    if (!trip.id) return [];
    return db.members.where('tripId').equals(trip.id).toArray();
  }, [trip.id]);

  const expensesQuery = useLiveQuery(async () => {
    if (!trip.id) return [];
    return db.expenses.where('tripId').equals(trip.id).reverse().toArray();
  }, [trip.id]);

  const activitiesQuery = useLiveQuery(async () => {
    if (!trip.id) return [];
    return db.activities.where('tripId').equals(trip.id).toArray();
  }, [trip.id]);

  const members = useMemo(() => membersQuery ?? [], [membersQuery]);
  const expenses = useMemo(() => expensesQuery ?? [], [expensesQuery]);
  const activities = useMemo(() => activitiesQuery ?? [], [activitiesQuery]);

  const analytics = useMemo(
    () => computeBudgetAnalytics(trip, activities, expenses, members.length),
    [trip, activities, expenses, members.length]
  );
  const totalActual = analytics.totalActual;

  const filteredExpenses = useMemo(() => {
    if (txDayFilter === -1) return expenses;
    return expenses.filter((e) => {
      const d = typeof e.dayNumber === 'number' && e.dayNumber >= 1 ? e.dayNumber : 0;
      return d === txDayFilter;
    });
  }, [expenses, txDayFilter]);

  const categoryTotals = useMemo(() => {
    const map = new Map<ExpenseCategory, number>();
    expenses.forEach((e) => {
      map.set(e.category, (map.get(e.category) ?? 0) + e.amount);
    });
    return Array.from(map.entries())
      .map(([cat, amount]) => ({
        cat,
        amount,
        pct: totalActual > 0 ? Math.round((amount / totalActual) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [expenses, totalActual]);

  const { balances, settlements } = useMemo(
    () => calculateSplitBill(members, expenses),
    [members, expenses]
  );

  const openAddExpense = (dayNumber?: number) => {
    setEditingExpense(null);
    setExpenseDraft(dayNumber !== undefined ? { dayNumber } : null);
    setExpenseSession((s) => s + 1);
    setExpenseSheetOpen(true);
  };

  const openEditExpense = (exp: Expense) => {
    setEditingExpense(exp);
    setExpenseDraft(null);
    setExpenseSession((s) => s + 1);
    setExpenseSheetOpen(true);
  };

  const handleSaveExpense = async (payload: ExpenseSubmitPayload) => {
    if (!trip.id) return;
    if (editingExpense?.id) {
      await db.expenses.update(editingExpense.id, {
        title: payload.title,
        amount: payload.amount,
        category: payload.category,
        dayNumber: payload.dayNumber,
        activityId: payload.activityId,
        paidByMemberId: payload.paidByMemberId,
        splitAmongMemberIds: payload.splitAmongMemberIds,
        splitMode: payload.splitMode,
        exactShares: payload.exactShares,
        items: payload.items,
        taxPercent: payload.taxPercent,
        servicePercent: payload.servicePercent,
        discountAmount: payload.discountAmount,
        discountType: payload.discountType,
        discountValue: payload.discountValue,
      });
      showToast(lang === 'id' ? 'Pengeluaran diperbarui!' : 'Expense updated!', 'success');
    } else {
      await db.expenses.add({
        title: payload.title,
        amount: payload.amount,
        category: payload.category,
        dayNumber: payload.dayNumber,
        activityId: payload.activityId,
        paidByMemberId: payload.paidByMemberId,
        splitAmongMemberIds: payload.splitAmongMemberIds,
        splitMode: payload.splitMode,
        exactShares: payload.exactShares,
        items: payload.items,
        taxPercent: payload.taxPercent,
        servicePercent: payload.servicePercent,
        discountAmount: payload.discountAmount,
        discountType: payload.discountType,
        discountValue: payload.discountValue,
        tripId: trip.id,
        date: new Date().toISOString().slice(0, 10),
      });
      showToast(lang === 'id' ? 'Pengeluaran dicatat!' : 'Expense saved!', 'success');
    }
    triggerHapticLight();
  };

  const handleDeleteExpense = async (exp: Expense) => {
    if (!exp.id) return;
    await db.expenses.delete(exp.id);
    setDeletedUndoExpense(exp);
    triggerHapticLight();
  };

  const handleUndoDeleteExpense = async () => {
    if (!deletedUndoExpense) return;
    const { id: _oldId, ...rest } = deletedUndoExpense;
    await db.expenses.add(rest);
    setDeletedUndoExpense(null);
    showToast(lang === 'id' ? 'Pengeluaran dipulihkan' : 'Expense restored', 'info');
  };

  const handleSaveTarget = async () => {
    if (!trip.id) return;
    const val = Math.max(0, Math.round(Number(targetInput) || 0));
    await db.trips.update(trip.id, { budgetTarget: val });
    setTargetModalOpen(false);
    showToast(lang === 'id' ? 'Target budget diperbarui!' : 'Budget target updated!', 'success');
  };

  const getMemberName = (id: number) => members.find((m) => m.id === id)?.name ?? '-';

  return (
    <div className="screen-animate px-4 pt-3.5 space-y-4">
      <SegmentedControl
        value={subTab}
        onChange={setSubTab}
        options={[
          { value: 'summary', label: t('summary') },
          { value: 'expenses', label: t('transactions') },
          { value: 'split', label: t('splitBill') },
        ]}
      />

      {/* Compact Currency & Rates Trigger */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
          {t('displayCurrency')}
        </span>
        <button
          type="button"
          onClick={() => setRatesSheetOpen(true)}
          className="min-h-[34px] px-3 rounded-[var(--radius-md)] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer focus-ring-visible transition-opacity hover:opacity-85"
          style={{
            background: 'var(--bg-surface)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <span className="font-bold" style={{ color: 'var(--brand-primary)' }}>
            {currency}
          </span>
          <span style={{ color: 'var(--text-muted)' }}>•</span>
          <SlidersHorizontal className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
          <span>{t('editRates')}</span>
        </button>
      </div>

      {/* SUB-TAB 1: BENTO SUMMARY */}
      {subTab === 'summary' && (
        <BudgetSummaryBento
          trip={trip}
          analytics={analytics}
          expenseCount={expenses.length}
          memberCount={members.length}
          categoryTotals={categoryTotals}
          onEditTarget={() => {
            setTargetInput(String(trip.budgetTarget));
            setTargetModalOpen(true);
          }}
          onAddExpense={openAddExpense}
          onSelectDayTransactions={(dayNum) => {
            setTxDayFilter(dayNum);
            setSubTab('expenses');
          }}
        />
      )}

      {/* SUB-TAB 2: TRANSACTIONS */}
      {subTab === 'expenses' && (
        <div className="space-y-3">
          {/* Day Filter Chips for Transactions */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setTxDayFilter(-1)}
              className="px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer transition-colors"
              style={{
                background: txDayFilter === -1 ? 'var(--brand-primary)' : 'var(--bg-surface)',
                color: txDayFilter === -1 ? 'var(--brand-on-primary)' : 'var(--text-secondary)',
                border: `1px solid ${txDayFilter === -1 ? 'var(--brand-primary)' : 'var(--border-subtle)'}`,
              }}
            >
              {t('allDays')}
            </button>
            <button
              type="button"
              onClick={() => setTxDayFilter(0)}
              className="px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer transition-colors"
              style={{
                background: txDayFilter === 0 ? 'var(--brand-primary)' : 'var(--bg-surface)',
                color: txDayFilter === 0 ? 'var(--brand-on-primary)' : 'var(--text-secondary)',
                border: `1px solid ${txDayFilter === 0 ? 'var(--brand-primary)' : 'var(--border-subtle)'}`,
              }}
            >
              {lang === 'id' ? 'Umum / Pra-Trip' : 'General / Pre-Trip'}
            </button>
            {Array.from({ length: Math.max(1, trip.daysCount) }, (_, i) => i + 1).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setTxDayFilter(d)}
                className="px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer transition-colors"
                style={{
                  background: txDayFilter === d ? 'var(--brand-primary)' : 'var(--bg-surface)',
                  color: txDayFilter === d ? 'var(--brand-on-primary)' : 'var(--text-secondary)',
                  border: `1px solid ${txDayFilter === d ? 'var(--brand-primary)' : 'var(--border-subtle)'}`,
                }}
              >
                {t('dayLabel')} {d}
              </button>
            ))}
          </div>

          {filteredExpenses.length > 0 && (
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                {filteredExpenses.length} {t('transactions').toLowerCase()}
              </span>
              <AppButton
                size="sm"
                leftIcon={<Plus className="w-3.5 h-3.5" />}
                onClick={() => openAddExpense(txDayFilter >= 0 ? txDayFilter : undefined)}
              >
                {t('newExpense')}
              </AppButton>
            </div>
          )}

          {filteredExpenses.length === 0 ? (
            <EmptyState
              icon={<Receipt className="w-7 h-7" />}
              title={lang === 'id' ? 'Belum ada transaksi' : 'No transactions yet'}
              description={
                lang === 'id'
                  ? 'Catat pengeluaran makan, transport, atau hotel agar budget terpantau.'
                  : 'Log meals, transport, or lodging to track your budget.'
              }
              actionLabel={t('newExpense')}
              onAction={() => openAddExpense(txDayFilter >= 0 ? txDayFilter : undefined)}
            />
          ) : (
            <div className="space-y-2.5">
              {filteredExpenses.map((exp, idx) => (
                <m.div
                  key={exp.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={getStaggerTransition(idx)}
                  onClick={() => openEditExpense(exp)}
                  className="rounded-[var(--radius-lg)] p-3.5 border flex items-center justify-between gap-3 cursor-pointer transition-all active:scale-[0.99]"
                  style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-sm font-semibold truncate">{exp.title}</p>
                      <span
                        className="text-[10px] font-semibold px-1.5 py-0.5 rounded-[var(--radius-sm)] shrink-0"
                        style={{
                          background: 'var(--bg-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        {typeof exp.dayNumber === 'number' && exp.dayNumber >= 1
                          ? `${t('dayLabel')} ${exp.dayNumber}`
                          : lang === 'id'
                            ? 'Pra-Trip'
                            : 'Pre-Trip'}
                      </span>
                      {exp.splitMode && exp.splitMode !== 'equal' && (
                        <span
                          className="text-[10px] font-semibold px-1.5 py-0.5 rounded-[var(--radius-sm)] shrink-0"
                          style={{
                            background: 'var(--brand-primary-soft)',
                            color: 'var(--brand-primary)',
                          }}
                        >
                          {exp.splitMode === 'itemized' ? t('splitModeItemized') : t('splitModeExact')}
                        </span>
                      )}
                    </div>
                    <p className="text-xs mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                      {exp.category} • {t('paidBy')}: {getMemberName(exp.paidByMemberId)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className="text-sm font-bold tabular-nums-strict"
                      style={{ color: 'var(--brand-primary)' }}
                    >
                      {formatMoney(exp.amount)}
                    </span>
                    <ChevronRight
                      className="w-4 h-4 shrink-0"
                      style={{ color: 'var(--text-muted)' }}
                      aria-hidden="true"
                    />
                  </div>
                </m.div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: SPLIT BILL */}
      {subTab === 'split' && trip.id && (
        <SplitBillSection
          key={trip.id}
          tripId={trip.id}
          tripName={trip.name}
          memberCount={members.length}
          balances={balances}
          settlements={settlements}
          onManageMembers={() => setMembersSheetOpen(true)}
        />
      )}

      {/* Add / Edit Expense Sheet (key increments only on open so close slide-down animates smoothly) */}
      <ExpenseFormSheet
        key={expenseSession}
        open={expenseSheetOpen}
        editingExpense={editingExpense}
        initialDraft={expenseDraft}
        daysCount={trip.daysCount}
        members={members}
        onClose={() => setExpenseSheetOpen(false)}
        onSave={handleSaveExpense}
        onDelete={handleDeleteExpense}
      />

      {/* Manage Members Sheet */}
      {trip.id && (
        <MembersSheet
          open={membersSheetOpen}
          tripId={trip.id}
          members={members}
          expenses={expenses}
          onClose={() => setMembersSheetOpen(false)}
        />
      )}

      {/* Edit Budget Target Modal */}
      <AppModal
        open={targetModalOpen}
        onClose={() => setTargetModalOpen(false)}
        title={t('editBudgetTarget')}
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <AppButton variant="secondary" onClick={() => setTargetModalOpen(false)}>
              {t('cancel')}
            </AppButton>
            <AppButton onClick={handleSaveTarget}>{t('updateExpense')}</AppButton>
          </div>
        }
      >
        <FormField label={t('budgetTarget')}>
          <CurrencyInput
            value={targetInput}
            onChange={setTargetInput}
            prefix="Rp"
            placeholder="0"
            autoFocus
          />
        </FormField>
      </AppModal>

      {/* Currency & Exchange Rates BottomSheet */}
      <BottomSheet
        open={ratesSheetOpen}
        onClose={() => setRatesSheetOpen(false)}
        title={`${t('displayCurrency')} & ${t('editRates')}`}
      >
        <div className="space-y-4 pt-1">
          <div className="space-y-2">
            <p className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {lang === 'id' ? 'Pilih Mata Uang Tampilan' : 'Select Display Currency'}
            </p>
            <div className="grid grid-cols-4 gap-2">
              {CURRENCIES.map((c) => {
                const active = currency === c;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCurrency(c)}
                    className="min-h-[40px] rounded-[var(--radius-md)] text-xs font-bold cursor-pointer transition-colors focus-ring-visible"
                    style={{
                      background: active ? 'var(--brand-primary)' : 'var(--bg-subtle)',
                      color: active ? 'var(--brand-on-primary)' : 'var(--text-primary)',
                      border: `1px solid ${active ? 'var(--brand-primary)' : 'var(--border-subtle)'}`,
                    }}
                  >
                    {c}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className="rounded-[var(--radius-md)] p-3 border flex items-center justify-between gap-2"
            style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold">
                {lang === 'id' ? 'Kurs Online Otomatis' : 'Live Exchange Rates'}
              </p>
              <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                {ratesUpdatedAt
                  ? `${lang === 'id' ? 'Diperbarui' : 'Updated'}: ${new Date(
                      ratesUpdatedAt
                    ).toLocaleString(lang === 'id' ? 'id-ID' : 'en-US', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}`
                  : lang === 'id'
                  ? 'Menggunakan kurs default offline'
                  : 'Using offline default rates'}
              </p>
            </div>
            <AppButton
              size="sm"
              variant="secondary"
              loading={ratesRefreshing}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
              onClick={() => void refreshLiveRates(false)}
            >
              {lang === 'id' ? 'Perbarui' : 'Update'}
            </AppButton>
          </div>

          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            {lang === 'id'
              ? 'Atau ubah manual nilai tukar 1 unit mata uang asing ke Rupiah (IDR).'
              : 'Or customize 1 foreign unit to Indonesian Rupiah (IDR) manually.'}
          </p>
          {CURRENCIES.filter((c) => c !== 'IDR').map((c) => (
            <FormField key={c} label={`1 ${c} = IDR`}>
              <input
                type="number"
                inputMode="numeric"
                className="field-input"
                value={rates[c]}
                onChange={(e) => updateRate(c, Number(e.target.value))}
              />
            </FormField>
          ))}
        </div>
      </BottomSheet>

      <Snackbar
        open={Boolean(deletedUndoExpense)}
        message={
          deletedUndoExpense
            ? `${t('expenseDeletedUndo')}: ${deletedUndoExpense.title}`
            : t('expenseDeletedUndo')
        }
        actionLabel={t('undo')}
        onAction={handleUndoDeleteExpense}
        onClose={() => setDeletedUndoExpense(null)}
      />
    </div>
  );
};
