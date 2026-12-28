import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type {
  DiscountType,
  Expense,
  ExpenseCategory,
  ExpenseItem,
  Member,
  SplitMode,
} from '../../types/models';
import { computeItemizedTotals } from '../../utils/splitBill';
import { BottomSheet } from '../BottomSheet';
import { AppButton, FormField, SegmentedControl } from '../ui';
import { ExpenseItemizedEditor } from './ExpenseItemizedEditor';

const EXPENSE_CATS: ExpenseCategory[] = [
  'Akomodasi',
  'Kuliner',
  'Transport',
  'Aktivitas',
  'Belanja',
  'Lainnya',
];

export interface ExpenseSubmitPayload {
  title: string;
  amount: number;
  category: ExpenseCategory;
  paidByMemberId: number;
  splitAmongMemberIds: number[];
  splitMode: SplitMode;
  exactShares?: Record<number, number>;
  items?: ExpenseItem[];
  taxPercent?: number;
  servicePercent?: number;
  discountAmount?: number;
  discountType?: DiscountType;
  discountValue?: number;
}

interface ExpenseFormSheetProps {
  open: boolean;
  editingExpense: Expense | null;
  members: Member[];
  onClose: () => void;
  onSave: (payload: ExpenseSubmitPayload) => Promise<void>;
  onDelete?: (expense: Expense) => void;
}

export const ExpenseFormSheet: React.FC<ExpenseFormSheetProps> = ({
  open,
  editingExpense,
  members,
  onClose,
  onSave,
  onDelete,
}) => {
  const { t, lang, formatMoney, showToast } = useApp();
  const allMemberIds = members.map((m) => m.id!).filter(Boolean);

  const [title, setTitle] = useState(editingExpense?.title ?? '');
  const [amount, setAmount] = useState(editingExpense ? String(editingExpense.amount) : '');
  const [category, setCategory] = useState<ExpenseCategory>(editingExpense?.category ?? 'Kuliner');
  const [paidBy, setPaidBy] = useState<number>(
    editingExpense?.paidByMemberId ?? allMemberIds[0] ?? 0
  );
  const [splitMode, setSplitMode] = useState<SplitMode>(editingExpense?.splitMode ?? 'equal');
  const [splitIds, setSplitIds] = useState<number[]>(
    editingExpense?.splitAmongMemberIds ?? allMemberIds
  );
  const [exactShares, setExactShares] = useState<Record<number, string>>(() => {
    const map: Record<number, string> = {};
    if (editingExpense?.exactShares) {
      for (const [k, v] of Object.entries(editingExpense.exactShares)) {
        map[Number(k)] = String(v);
      }
    }
    return map;
  });
  const [items, setItems] = useState<ExpenseItem[]>(() =>
    editingExpense?.items && editingExpense.items.length > 0
      ? editingExpense.items
      : [{ id: 'item-1', name: '', price: 0, memberIds: allMemberIds.slice(0, 1) }]
  );
  const [taxPercent, setTaxPercent] = useState(
    editingExpense?.taxPercent ? String(editingExpense.taxPercent) : ''
  );
  const [servicePercent, setServicePercent] = useState(
    editingExpense?.servicePercent ? String(editingExpense.servicePercent) : ''
  );
  const [discountType, setDiscountType] = useState<DiscountType>(
    editingExpense?.discountType ?? 'amount'
  );
  const [discountValue, setDiscountValue] = useState(() => {
    const val = editingExpense?.discountValue ?? editingExpense?.discountAmount;
    return val ? String(val) : '';
  });
  const [saving, setSaving] = useState(false);

  const itemizedTotals = computeItemizedTotals(
    items,
    Number(taxPercent) || 0,
    Number(servicePercent) || 0,
    Number(discountValue) || 0,
    undefined,
    discountType
  );

  const exactSum = members.reduce((sum, m) => sum + (Number(exactShares[m.id ?? -1]) || 0), 0);
  const exactDiff = (Number(amount) || 0) - exactSum;

  const toggleSplitMember = (memberId: number) => {
    setSplitIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId]
    );
  };

  const handleSubmit = async () => {
    const clean = title.trim();
    const finalAmount = splitMode === 'itemized' ? itemizedTotals.grandTotal : Math.round(Number(amount) || 0);

    if (!clean || finalAmount <= 0) {
      showToast(
        lang === 'id' ? 'Isi keperluan dan nominal valid' : 'Enter description and valid amount',
        'warning'
      );
      return;
    }

    let finalExactShares: Record<number, number> | undefined;
    let finalSplitIds = splitIds.length > 0 ? splitIds : allMemberIds;

    if (splitMode === 'exact') {
      finalExactShares = {};
      for (const m of members) {
        if (m.id !== undefined) {
          const val = Math.max(0, Math.round(Number(exactShares[m.id]) || 0));
          if (val > 0) finalExactShares[m.id] = val;
        }
      }
      if (Object.keys(finalExactShares).length === 0) {
        showToast(
          lang === 'id' ? 'Isi nominal minimal 1 anggota' : 'Enter amount for at least 1 member',
          'warning'
        );
        return;
      }
      finalSplitIds = Object.keys(finalExactShares).map(Number);
    }

    if (splitMode === 'itemized') {
      const validItems = items.filter((i) => i.price > 0 && i.memberIds.length > 0);
      if (validItems.length === 0) {
        showToast(
          lang === 'id' ? 'Tambahkan minimal 1 item berharga & anggota' : 'Add at least 1 priced item with members',
          'warning'
        );
        return;
      }
      finalSplitIds = Array.from(new Set(validItems.flatMap((i) => i.memberIds)));
    }

    setSaving(true);
    try {
      await onSave({
        title: clean,
        amount: finalAmount,
        category,
        paidByMemberId: paidBy || allMemberIds[0] || 0,
        splitAmongMemberIds: finalSplitIds,
        splitMode,
        exactShares: finalExactShares,
        items: splitMode === 'itemized' ? items.filter((i) => i.price > 0) : undefined,
        taxPercent: splitMode === 'itemized' ? Number(taxPercent) || 0 : undefined,
        servicePercent: splitMode === 'itemized' ? Number(servicePercent) || 0 : undefined,
        discountAmount: splitMode === 'itemized' ? itemizedTotals.discount : undefined,
        discountType: splitMode === 'itemized' ? discountType : undefined,
        discountValue: splitMode === 'itemized' ? Number(discountValue) || 0 : undefined,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={editingExpense ? t('editExpense') : t('newExpense')}
      footer={
        <div className="flex gap-2.5">
          {editingExpense && onDelete && (
            <AppButton
              variant="danger"
              aria-label={t('delete')}
              disabled={saving}
              onClick={() => {
                onClose();
                onDelete(editingExpense);
              }}
              className="!px-3.5"
            >
              <Trash2 className="w-4 h-4" />
            </AppButton>
          )}
          <AppButton fullWidth loading={saving} onClick={handleSubmit}>
            {editingExpense ? t('updateExpense') : t('saveExpense')}
          </AppButton>
        </div>
      }
    >
      <div className="space-y-3.5 pt-1">
        <FormField label={t('expenseTitle')} required>
          <input
            type="text"
            className="field-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('expenseTitlePlaceholder')}
          />
        </FormField>

        <div className="grid grid-cols-2 gap-3">
          {splitMode !== 'itemized' && (
            <FormField label={t('amountIdr')} required>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                className="field-input"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
              />
            </FormField>
          )}
          <FormField label={t('category')} className={splitMode === 'itemized' ? 'col-span-2' : ''}>
            <div className="select-wrap">
              <select
                className="field-select"
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              >
                {EXPENSE_CATS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </FormField>
        </div>

        <FormField label={t('paidBy')}>
          <div className="select-wrap">
            <select
              className="field-select"
              value={paidBy}
              onChange={(e) => setPaidBy(Number(e.target.value))}
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
        </FormField>

        {/* 3-Mode Split Selector */}
        <div className="space-y-2.5">
          <span className="field-label">{t('splitAmong')}</span>
          <SegmentedControl
            value={splitMode}
            onChange={setSplitMode}
            options={[
              { value: 'equal', label: t('splitModeEqual') },
              { value: 'exact', label: t('splitModeExact') },
              { value: 'itemized', label: t('splitModeItemized') },
            ]}
          />

          {splitMode === 'equal' && (
            <div className="flex flex-wrap gap-2 pt-0.5">
              {members.map((m) => {
                const selected = m.id !== undefined && splitIds.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => m.id !== undefined && toggleSplitMember(m.id)}
                    className="px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-semibold cursor-pointer transition-colors focus-ring-visible"
                    style={{
                      background: selected ? 'var(--brand-primary)' : 'var(--bg-subtle)',
                      color: selected ? 'var(--brand-on-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    {m.name}
                  </button>
                );
              })}
            </div>
          )}

          {splitMode === 'exact' && (
            <div className="space-y-2.5 pt-1">
              {members.map((m) => (
                <div
                  key={m.id}
                  className="p-2.5 rounded-[var(--radius-md)] border flex items-center justify-between gap-3"
                  style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span
                      className="w-7 h-7 rounded-full text-white text-[11px] font-bold flex items-center justify-center shrink-0"
                      style={{ background: m.color }}
                    >
                      {m.name.slice(0, 2).toUpperCase()}
                    </span>
                    <span className="text-sm font-semibold truncate">{m.name}</span>
                  </div>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    className="field-input w-[144px] shrink-0 h-10 text-right tabular-nums-strict"
                    value={exactShares[m.id ?? -1] ?? ''}
                    onChange={(e) =>
                      m.id !== undefined &&
                      setExactShares((prev) => ({ ...prev, [m.id!]: e.target.value }))
                    }
                    placeholder="0"
                  />
                </div>
              ))}
              <p
                className="text-xs font-semibold tabular-nums-strict px-0.5"
                style={{
                  color: exactDiff === 0 ? 'var(--status-success)' : 'var(--status-warning)',
                }}
              >
                {exactDiff === 0
                  ? `✓ ${t('exactBalanced')}`
                  : `${t('remainingDiff')}: ${formatMoney(Math.abs(exactDiff))}`}
              </p>
            </div>
          )}

          {splitMode === 'itemized' && (
            <ExpenseItemizedEditor
              items={items}
              members={members}
              taxPercent={taxPercent}
              servicePercent={servicePercent}
              discountType={discountType}
              discountValue={discountValue}
              onChangeItems={setItems}
              onChangeTax={setTaxPercent}
              onChangeService={setServicePercent}
              onChangeDiscountType={setDiscountType}
              onChangeDiscountValue={setDiscountValue}
            />
          )}
        </div>
      </div>
    </BottomSheet>
  );
};
