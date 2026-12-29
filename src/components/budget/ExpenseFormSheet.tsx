import React, { useState } from 'react';
import { ChevronDown, Trash2, Users } from 'lucide-react';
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
import { AppButton, CurrencyInput, FormField, SegmentedControl } from '../ui';
import { ExpenseItemizedEditor } from './ExpenseItemizedEditor';
import { ReceiptScanBanner } from './ReceiptScanBanner';
import type { ScannedReceiptData } from '../../utils/receiptScanner';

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
  dayNumber?: number;
  activityId?: number;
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

export interface ExpenseInitialDraft {
  title?: string;
  amount?: number;
  category?: ExpenseCategory;
  dayNumber?: number;
  activityId?: number;
}

interface ExpenseFormSheetProps {
  open: boolean;
  editingExpense: Expense | null;
  initialDraft?: ExpenseInitialDraft | null;
  daysCount: number;
  members: Member[];
  onClose: () => void;
  onSave: (payload: ExpenseSubmitPayload) => Promise<void>;
  onDelete?: (expense: Expense) => void;
}

export const ExpenseFormSheet: React.FC<ExpenseFormSheetProps> = ({
  open,
  editingExpense,
  initialDraft,
  daysCount,
  members,
  onClose,
  onSave,
  onDelete,
}) => {
  const { t, lang, formatMoney, showToast } = useApp();
  const allMemberIds = members.map((m) => m.id!).filter(Boolean);

  const [title, setTitle] = useState(editingExpense?.title ?? initialDraft?.title ?? '');
  const [amount, setAmount] = useState(() => {
    if (editingExpense) return String(editingExpense.amount);
    if (initialDraft?.amount && initialDraft.amount > 0) return String(initialDraft.amount);
    return '';
  });
  const [category, setCategory] = useState<ExpenseCategory>(
    editingExpense?.category ?? initialDraft?.category ?? 'Kuliner'
  );
  const [dayNumber, setDayNumber] = useState<number>(
    editingExpense?.dayNumber ?? initialDraft?.dayNumber ?? 0
  );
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
  const [splitExpanded, setSplitExpanded] = useState(() => {
    if (!editingExpense) return false;
    if (editingExpense.splitMode && editingExpense.splitMode !== 'equal') return true;
    const savedSplit = editingExpense.splitAmongMemberIds ?? [];
    return savedSplit.length > 0 && savedSplit.length < allMemberIds.length;
  });
  const [saving, setSaving] = useState(false);

  const isGroupTrip = members.length > 1;
  const payerName =
    members.find((m) => m.id === (paidBy || allMemberIds[0]))?.name ?? members[0]?.name ?? '-';
  const splitSummaryText = (() => {
    if (splitMode === 'itemized') {
      return `${t('paidBy')} ${payerName} • ${t('splitModeItemized')}`;
    }
    if (splitMode === 'exact') {
      return `${t('paidBy')} ${payerName} • ${t('splitModeExact')}`;
    }
    const activeCount = splitIds.length > 0 ? splitIds.length : allMemberIds.length;
    const scopeText =
      activeCount === allMemberIds.length
        ? lang === 'id'
          ? `Bagi rata (${activeCount} org)`
          : `Split equally (${activeCount})`
        : lang === 'id'
          ? `Bagi ${activeCount} dari ${allMemberIds.length} org`
          : `Split ${activeCount} of ${allMemberIds.length}`;
    return `${t('paidBy')} ${payerName} • ${scopeText}`;
  })();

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

  const handleReceiptScanned = (receipt: ScannedReceiptData) => {
    if (receipt.merchantName) setTitle(receipt.merchantName);
    setCategory(receipt.category);

    if (isGroupTrip && receipt.items.length > 0) {
      const defaultMemberId = paidBy || allMemberIds[0];
      setSplitExpanded(true);
      setSplitMode('itemized');
      setItems(
        receipt.items.map((it, idx) => ({
          id: `scan-${Date.now()}-${idx}`,
          name: it.name,
          price: it.price,
          discountType: it.discountAmount ? 'amount' : undefined,
          discountValue: it.discountAmount || undefined,
          memberIds: defaultMemberId ? [defaultMemberId] : [],
        }))
      );
      setTaxPercent(receipt.taxPercent > 0 ? String(receipt.taxPercent) : '');
      setServicePercent(receipt.servicePercent > 0 ? String(receipt.servicePercent) : '');
      setDiscountType('amount');
      setDiscountValue(receipt.discountAmount > 0 ? String(receipt.discountAmount) : '');
    } else if (receipt.grandTotal > 0) {
      setAmount(String(receipt.grandTotal));
    }

    showToast(
      lang === 'id' ? 'Data struk berhasil diisi!' : 'Receipt data filled!',
      'success'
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
        dayNumber: dayNumber > 0 ? dayNumber : undefined,
        activityId: editingExpense?.activityId ?? initialDraft?.activityId,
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

  const daysList = Array.from({ length: Math.max(1, daysCount) }, (_, i) => i + 1);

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
              className="!px-3.5 shrink-0"
            >
              <Trash2 className="w-4 h-4" />
            </AppButton>
          )}
          <AppButton className="flex-1 min-w-0" loading={saving} onClick={handleSubmit}>
            {editingExpense ? t('updateExpense') : t('saveExpense')}
          </AppButton>
        </div>
      }
    >
      <div className="space-y-3.5 pt-1">
        {!editingExpense && (
          <ReceiptScanBanner
            isGroupTrip={isGroupTrip}
            onScanned={handleReceiptScanned}
          />
        )}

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
              <CurrencyInput
                value={amount}
                onChange={setAmount}
                prefix="Rp"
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

        {/* Trip Day Selector (Umum/Pra-Trip + Hari 1..N) */}
        <FormField label={lang === 'id' ? 'Untuk Hari' : 'Trip Day'}>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            <button
              type="button"
              onClick={() => setDayNumber(0)}
              className="px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer transition-colors"
              style={{
                background: dayNumber === 0 ? 'var(--brand-primary)' : 'var(--bg-subtle)',
                color: dayNumber === 0 ? 'var(--brand-on-primary)' : 'var(--text-secondary)',
              }}
            >
              {lang === 'id' ? 'Umum / Pra-Trip' : 'General / Pre-Trip'}
            </button>
            {daysList.map((d) => {
              const active = dayNumber === d;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDayNumber(d)}
                  className="px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer transition-colors"
                  style={{
                    background: active ? 'var(--brand-primary)' : 'var(--bg-subtle)',
                    color: active ? 'var(--brand-on-primary)' : 'var(--text-secondary)',
                  }}
                >
                  {t('dayLabel')} {d}
                </button>
              );
            })}
          </div>
        </FormField>

        {/* Progressive Disclosure: Split Bill only shown when trip has > 1 member */}
        {isGroupTrip && (
          <div
            className="rounded-[var(--radius-lg)] border overflow-hidden"
            style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
          >
            <button
              type="button"
              onClick={() => setSplitExpanded((prev) => !prev)}
              aria-expanded={splitExpanded}
              className="w-full min-h-[48px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer focus-ring-visible transition-opacity hover:opacity-90"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-8 h-8 rounded-[var(--radius-sm)] flex items-center justify-center shrink-0"
                  style={{ background: 'var(--brand-primary-soft)', color: 'var(--brand-primary)' }}
                >
                  <Users className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold leading-tight" style={{ color: 'var(--text-primary)' }}>
                    {t('splitBill')}
                  </p>
                  <p className="text-[11px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    {splitSummaryText}
                  </p>
                </div>
              </div>
              <span
                className="inline-flex items-center gap-1 text-xs font-semibold shrink-0"
                style={{ color: 'var(--brand-primary)' }}
              >
                <span>{splitExpanded ? (lang === 'id' ? 'Tutup' : 'Hide') : (lang === 'id' ? 'Atur' : 'Customize')}</span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform duration-200 ${splitExpanded ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </span>
            </button>

            <div
              className={`grid transition-[grid-template-rows,opacity] duration-250 ease-out ${
                splitExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 pointer-events-none'
              }`}
            >
              <div className="overflow-hidden min-h-0">
                <div
                  className="px-3.5 pb-3.5 pt-2.5 border-t space-y-3"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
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
                            <CurrencyInput
                              value={exactShares[m.id ?? -1] ?? ''}
                              onChange={(raw) =>
                                m.id !== undefined &&
                                setExactShares((prev) => ({ ...prev, [m.id!]: raw }))
                              }
                              className="w-[144px] shrink-0 h-10 text-right"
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
              </div>
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  );
};
