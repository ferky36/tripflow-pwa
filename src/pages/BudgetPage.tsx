import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, SlidersHorizontal, Trash2, Users } from 'lucide-react';
import { db } from '../db/database';
import { useApp } from '../context/AppContext';
import type { CurrencyCode, ExpenseCategory, Trip } from '../types/models';
import { calculateSplitBill } from '../utils/splitBill';
import { BottomSheet } from '../components/BottomSheet';

const CURRENCIES: CurrencyCode[] = ['IDR', 'USD', 'JPY', 'SGD', 'EUR', 'MYR', 'THB'];
const EXPENSE_CATS: ExpenseCategory[] = [
  'Akomodasi',
  'Kuliner',
  'Transport',
  'Aktivitas',
  'Belanja',
  'Lainnya',
];
const MEMBER_COLORS = ['#0D9488', '#EA580C', '#0284C7', '#059669', '#D97706', '#DC2626'];

interface BudgetPageProps {
  trip: Trip;
}

export const BudgetPage: React.FC<BudgetPageProps> = ({ trip }) => {
  const { t, currency, setCurrency, rates, updateRate, formatMoney, showToast, lang } = useApp();
  const [subTab, setSubTab] = useState<'summary' | 'expenses' | 'split'>('summary');
  const [settledKeys, setSettledKeys] = useState<Record<string, boolean>>({});

  // Sheets
  const [expenseSheetOpen, setExpenseSheetOpen] = useState(false);
  const [membersSheetOpen, setMembersSheetOpen] = useState(false);
  const [ratesSheetOpen, setRatesSheetOpen] = useState(false);

  // Add Expense form
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('Kuliner');
  const [expPaidBy, setExpPaidBy] = useState<number | ''>('');
  const [expSplitIds, setExpSplitIds] = useState<number[]>([]);

  // New Member form
  const [newMemberName, setNewMemberName] = useState('');

  const members =
    useLiveQuery(async () => {
      if (!trip.id) return [];
      return db.members.where('tripId').equals(trip.id).toArray();
    }, [trip.id]) ?? [];

  const expenses =
    useLiveQuery(async () => {
      if (!trip.id) return [];
      return db.expenses.where('tripId').equals(trip.id).reverse().toArray();
    }, [trip.id]) ?? [];

  const totalActual = useMemo(() => expenses.reduce((s, e) => s + e.amount, 0), [expenses]);
  const budgetPct = trip.budgetTarget > 0 ? Math.min(100, Math.round((totalActual / trip.budgetTarget) * 100)) : 0;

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

  const openAddExpense = () => {
    const allIds = members.map((m) => m.id!).filter(Boolean);
    setExpTitle('');
    setExpAmount('');
    setExpCategory('Kuliner');
    setExpPaidBy(allIds[0] ?? '');
    setExpSplitIds(allIds);
    setExpenseSheetOpen(true);
  };

  const handleSaveExpense = async () => {
    if (!trip.id) return;
    const clean = expTitle.trim();
    const num = Number(expAmount);
    if (!clean || !num || num <= 0) {
      showToast(lang === 'id' ? 'Isi keperluan dan nominal valid' : 'Enter description and valid amount');
      return;
    }
    const paidBy = Number(expPaidBy) || members[0]?.id || 0;
    const splitIds = expSplitIds.length > 0 ? expSplitIds : members.map((m) => m.id!).filter(Boolean);

    await db.expenses.add({
      tripId: trip.id,
      title: clean,
      category: expCategory,
      amount: Math.round(num),
      paidByMemberId: paidBy,
      splitAmongMemberIds: splitIds,
      date: new Date().toISOString().slice(0, 10),
    });
    setExpenseSheetOpen(false);
    showToast(lang === 'id' ? 'Pengeluaran dicatat!' : 'Expense saved!');
  };

  const handleDeleteExpense = async (id: number) => {
    await db.expenses.delete(id);
    showToast(lang === 'id' ? 'Pengeluaran dihapus' : 'Expense deleted');
  };

  const handleAddMember = async () => {
    if (!trip.id) return;
    const clean = newMemberName.trim();
    if (!clean) return;
    await db.members.add({
      tripId: trip.id,
      name: clean,
      color: MEMBER_COLORS[members.length % MEMBER_COLORS.length],
    });
    setNewMemberName('');
    showToast(lang === 'id' ? `${clean} ditambahkan ke grup` : `${clean} added to group`);
  };

  const handleDeleteMember = async (id: number) => {
    if (members.length <= 1) {
      showToast(lang === 'id' ? 'Minimal 1 anggota di grup' : 'At least 1 member required');
      return;
    }
    await db.members.delete(id);
  };

  const getMemberName = (id: number) => members.find((m) => m.id === id)?.name ?? '-';

  return (
    <div className="screen-animate px-4 pt-3.5 space-y-4">
      {/* Sub-tab Segmented Control */}
      <div className="grid grid-cols-3 p-1 rounded-xl" style={{ background: 'var(--app-surface-2)' }}>
        {(['summary', 'expenses', 'split'] as const).map((tab) => {
          const active = subTab === tab;
          const label =
            tab === 'summary' ? t('summary') : tab === 'expenses' ? t('transactions') : t('splitBill');
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setSubTab(tab)}
              className="py-2 rounded-lg text-xs font-bold cursor-pointer transition"
              style={{
                background: active ? 'var(--app-surface)' : 'transparent',
                color: active ? 'var(--app-text)' : 'var(--app-text-3)',
                boxShadow: active ? 'var(--app-shadow)' : 'none',
              }}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Multi-Currency Strip */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {CURRENCIES.map((c) => {
            const active = currency === c;
            return (
              <button
                key={c}
                type="button"
                onClick={() => setCurrency(c)}
                className="px-2.5 py-1.5 rounded-lg text-xs font-bold shrink-0 cursor-pointer transition"
                style={{
                  background: active ? 'var(--app-primary)' : 'var(--app-surface)',
                  color: active ? '#FFFFFF' : 'var(--app-text-2)',
                  border: `1px solid ${active ? 'var(--app-primary)' : 'var(--app-border)'}`,
                }}
              >
                {c}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => setRatesSheetOpen(true)}
          className="h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
          style={{ background: 'var(--app-surface-2)', color: 'var(--app-text-2)' }}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>{t('editRates')}</span>
        </button>
      </div>

      {/* SUB-TAB 1: SUMMARY */}
      {subTab === 'summary' && (
        <div className="space-y-3.5">
          <div
            className="rounded-2xl p-4 border"
            style={{
              background: 'var(--app-surface)',
              borderColor: 'var(--app-border)',
              boxShadow: 'var(--app-shadow)',
            }}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium" style={{ color: 'var(--app-text-3)' }}>
                  {t('actualSpent')}
                </p>
                <p className="text-2xl font-extrabold tabular-nums mt-0.5">
                  {formatMoney(totalActual)}
                </p>
              </div>
              <span
                className="px-2.5 py-1 rounded-xl text-xs font-bold shrink-0"
                style={{
                  background: budgetPct > 90 ? 'var(--app-danger-soft)' : 'var(--app-success-soft)',
                  color: budgetPct > 90 ? 'var(--app-danger)' : 'var(--app-success)',
                }}
              >
                {budgetPct}% {t('used')}
              </span>
            </div>

            <div
              className="w-full h-2.5 rounded-full mt-3.5 overflow-hidden"
              style={{ background: 'var(--app-surface-2)' }}
            >
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${budgetPct}%`,
                  background: budgetPct > 90 ? 'var(--app-danger)' : 'var(--app-primary)',
                }}
              />
            </div>

            <div className="flex justify-between text-xs mt-2.5" style={{ color: 'var(--app-text-3)' }}>
              <span>
                {t('target')}: <strong style={{ color: 'var(--app-text)' }}>{formatMoney(trip.budgetTarget)}</strong>
              </span>
              <span>
                {t('remaining')}:{' '}
                <strong style={{ color: 'var(--app-success)' }}>
                  {formatMoney(Math.max(0, trip.budgetTarget - totalActual))}
                </strong>
              </span>
            </div>
          </div>

          <div
            className="rounded-2xl p-4 border space-y-3"
            style={{ background: 'var(--app-surface)', borderColor: 'var(--app-border)' }}
          >
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--app-text-3)' }}>
                {t('byCategory')}
              </h4>
              <button
                type="button"
                onClick={openAddExpense}
                className="text-xs font-bold cursor-pointer"
                style={{ color: 'var(--app-primary)' }}
              >
                {t('addExpense')}
              </button>
            </div>
            {categoryTotals.length === 0 ? (
              <p className="text-xs py-2" style={{ color: 'var(--app-text-3)' }}>
                {lang === 'id' ? 'Belum ada pengeluaran dicatat.' : 'No expenses recorded yet.'}
              </p>
            ) : (
              <div className="space-y-3">
                {categoryTotals.map((c) => (
                  <div key={c.cat}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-semibold">{c.cat}</span>
                      <span className="font-bold tabular-nums">{formatMoney(c.amount)}</span>
                    </div>
                    <div
                      className="w-full h-1.5 rounded-full overflow-hidden"
                      style={{ background: 'var(--app-surface-2)' }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${c.pct}%`, background: 'var(--app-primary)' }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 2: TRANSACTIONS */}
      {subTab === 'expenses' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold" style={{ color: 'var(--app-text-3)' }}>
              {expenses.length} {t('transactions').toLowerCase()}
            </span>
            <button
              type="button"
              onClick={openAddExpense}
              className="h-9 px-3.5 rounded-xl text-xs font-bold text-white flex items-center gap-1 cursor-pointer"
              style={{ background: 'var(--app-primary)' }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t('newExpense')}</span>
            </button>
          </div>

          {expenses.length === 0 ? (
            <div
              className="rounded-2xl p-6 border text-center"
              style={{ background: 'var(--app-surface)', borderColor: 'var(--app-border)' }}
            >
              <p className="text-xs" style={{ color: 'var(--app-text-3)' }}>
                {lang === 'id' ? 'Belum ada transaksi.' : 'No transactions yet.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {expenses.map((exp) => (
                <div
                  key={exp.id}
                  className="rounded-2xl p-3.5 border flex items-center justify-between gap-2"
                  style={{ background: 'var(--app-surface)', borderColor: 'var(--app-border)' }}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">{exp.title}</p>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--app-text-3)' }}>
                      {exp.category} • {t('paidBy')}: {getMemberName(exp.paidByMemberId)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-bold tabular-nums" style={{ color: 'var(--app-primary)' }}>
                      {formatMoney(exp.amount)}
                    </span>
                    {exp.id && (
                      <button
                        type="button"
                        onClick={() => handleDeleteExpense(exp.id!)}
                        aria-label={t('delete')}
                        className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
                        style={{ background: 'var(--app-danger-soft)', color: 'var(--app-danger)' }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: SPLIT BILL */}
      {subTab === 'split' && (
        <div className="space-y-3.5">
          <div
            className="rounded-2xl p-4 border space-y-3"
            style={{ background: 'var(--app-surface)', borderColor: 'var(--app-border)' }}
          >
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--app-text-3)' }}>
                {t('groupContrib')} ({members.length})
              </h4>
              <button
                type="button"
                onClick={() => setMembersSheetOpen(true)}
                className="text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                style={{ color: 'var(--app-primary)' }}
              >
                <Users className="w-3.5 h-3.5" />
                <span>{t('manageMembers')}</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {balances.map((b) => (
                <div key={b.member.id} className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0"
                      style={{ background: b.member.color }}
                    >
                      {b.member.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold truncate">{b.member.name}</p>
                      <p className="text-[11px]" style={{ color: 'var(--app-text-3)' }}>
                        {lang === 'id' ? 'Bayar' : 'Paid'}: {formatMoney(b.paid)}
                      </p>
                    </div>
                  </div>
                  <span
                    className="text-xs font-bold tabular-nums shrink-0"
                    style={{
                      color:
                        b.net > 100
                          ? 'var(--app-success)'
                          : b.net < -100
                          ? 'var(--app-danger)'
                          : 'var(--app-text-3)',
                    }}
                  >
                    {b.net > 100 ? '+' : ''}
                    {formatMoney(b.net)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Settlement Recommendations */}
          <div
            className="rounded-2xl p-4 border space-y-3"
            style={{ background: 'var(--app-surface)', borderColor: 'var(--app-border)' }}
          >
            <h4 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--app-text-3)' }}>
              {t('settlementPlan')}
            </h4>
            {settlements.length === 0 ? (
              <p className="text-xs font-semibold" style={{ color: 'var(--app-success)' }}>
                ✓ {t('allSettled')}
              </p>
            ) : (
              <div className="space-y-2.5">
                {settlements.map((s) => {
                  const key = `${s.from.id}-${s.to.id}`;
                  const isPaid = Boolean(settledKeys[key]);
                  return (
                    <div
                      key={key}
                      className="p-3 rounded-xl flex items-center justify-between gap-2"
                      style={{ background: 'var(--app-surface-2)' }}
                    >
                      <div className="text-xs">
                        <p className="font-bold">
                          {s.from.name} → {s.to.name}
                        </p>
                        <p className="font-bold tabular-nums mt-0.5" style={{ color: 'var(--app-primary)' }}>
                          {formatMoney(s.amount)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setSettledKeys((prev) => ({ ...prev, [key]: !prev[key] }))
                        }
                        className="px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition"
                        style={{
                          background: isPaid ? 'var(--app-success-soft)' : 'var(--app-surface)',
                          color: isPaid ? 'var(--app-success)' : 'var(--app-text)',
                          border: `1px solid ${isPaid ? 'transparent' : 'var(--app-border)'}`,
                        }}
                      >
                        {isPaid ? `✓ ${t('settled')}` : t('markSettled')}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add Expense BottomSheet */}
      <BottomSheet
        open={expenseSheetOpen}
        onClose={() => setExpenseSheetOpen(false)}
        title={t('newExpense')}
        footer={
          <button
            type="button"
            onClick={handleSaveExpense}
            className="w-full h-[46px] rounded-xl text-sm font-bold text-white cursor-pointer"
            style={{ background: 'var(--app-primary)' }}
          >
            {t('saveExpense')}
          </button>
        }
      >
        <div className="space-y-3.5 pt-1">
          <div className="field-group">
            <label htmlFor="exp-title" className="field-label">{t('expenseTitle')}</label>
            <input
              id="exp-title"
              type="text"
              className="field-input"
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              placeholder="Contoh: Makan Malam Seafood"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="field-group">
              <label htmlFor="exp-amount" className="field-label">{t('amountIdr')}</label>
              <input
                id="exp-amount"
                type="number"
                min={0}
                className="field-input"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="250000"
              />
            </div>
            <div className="field-group">
              <label htmlFor="exp-cat" className="field-label">{t('category')}</label>
              <div className="select-wrap">
                <select
                  id="exp-cat"
                  className="field-select"
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                >
                  {EXPENSE_CATS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="field-group">
            <label htmlFor="exp-payer" className="field-label">{t('paidBy')}</label>
            <div className="select-wrap">
              <select
                id="exp-payer"
                className="field-select"
                value={expPaidBy}
                onChange={(e) => setExpPaidBy(Number(e.target.value))}
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="field-group">
            <label className="field-label">{t('splitAmong')}</label>
            <div className="flex flex-wrap gap-2">
              {members.map((m) => {
                const selected = m.id !== undefined && expSplitIds.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      if (!m.id) return;
                      setExpSplitIds((prev) =>
                        prev.includes(m.id!) ? prev.filter((x) => x !== m.id) : [...prev, m.id!]
                      );
                    }}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition"
                    style={{
                      background: selected ? 'var(--app-primary)' : 'var(--app-surface-2)',
                      color: selected ? '#FFFFFF' : 'var(--app-text-2)',
                    }}
                  >
                    {m.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </BottomSheet>

      {/* Manage Members BottomSheet */}
      <BottomSheet
        open={membersSheetOpen}
        onClose={() => setMembersSheetOpen(false)}
        title={t('manageMembers')}
      >
        <div className="space-y-3 pt-1">
          <div className="flex gap-2">
            <input
              type="text"
              className="field-input flex-1"
              value={newMemberName}
              onChange={(e) => setNewMemberName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAddMember();
              }}
              placeholder={lang === 'id' ? 'Nama anggota baru...' : 'New member name...'}
            />
            <button
              type="button"
              onClick={handleAddMember}
              className="h-[44px] px-4 rounded-xl text-xs font-bold text-white cursor-pointer shrink-0"
              style={{ background: 'var(--app-primary)' }}
            >
              {t('addActivity')}
            </button>
          </div>

          <div className="space-y-2">
            {members.map((m) => (
              <div
                key={m.id}
                className="p-3 rounded-xl flex items-center justify-between"
                style={{ background: 'var(--app-surface-2)' }}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-7 h-7 rounded-full text-white text-xs font-bold flex items-center justify-center"
                    style={{ background: m.color }}
                  >
                    {m.name.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="text-sm font-bold">{m.name}</span>
                </div>
                {members.length > 1 && m.id && (
                  <button
                    type="button"
                    onClick={() => handleDeleteMember(m.id!)}
                    className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
                    style={{ background: 'var(--app-danger-soft)', color: 'var(--app-danger)' }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </BottomSheet>

      {/* Edit Exchange Rates BottomSheet */}
      <BottomSheet
        open={ratesSheetOpen}
        onClose={() => setRatesSheetOpen(false)}
        title={t('editRates')}
      >
        <div className="space-y-3 pt-1">
          <p className="text-xs" style={{ color: 'var(--app-text-3)' }}>
            {lang === 'id'
              ? 'Atur nilai tukar 1 unit mata uang asing ke Rupiah (IDR).'
              : 'Customize exchange rate of 1 foreign unit to Indonesian Rupiah (IDR).'}
          </p>
          {CURRENCIES.filter((c) => c !== 'IDR').map((c) => (
            <div key={c} className="field-group">
              <label htmlFor={`rate-${c}`} className="field-label">
                1 {c} = IDR
              </label>
              <input
                id={`rate-${c}`}
                type="number"
                className="field-input"
                value={rates[c]}
                onChange={(e) => updateRate(c, Number(e.target.value))}
              />
            </div>
          ))}
        </div>
      </BottomSheet>
    </div>
  );
};
