import React, { useState } from 'react';
import { Percent, Plus, Tag, Trash2, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { DiscountType, ExpenseItem, Member } from '../../types/models';
import { computeItemizedTotals, convertDiscountValue } from '../../utils/splitBill';
import { CurrencyInput, IconButton } from '../ui';

interface ExpenseItemizedEditorProps {
  items: ExpenseItem[];
  members: Member[];
  taxPercent: string;
  servicePercent: string;
  discountType: DiscountType;
  discountValue: string;
  onChangeItems: (items: ExpenseItem[]) => void;
  onChangeTax: (val: string) => void;
  onChangeService: (val: string) => void;
  onChangeDiscountType: (type: DiscountType) => void;
  onChangeDiscountValue: (val: string) => void;
}

export const ExpenseItemizedEditor: React.FC<ExpenseItemizedEditorProps> = ({
  items,
  members,
  taxPercent,
  servicePercent,
  discountType,
  discountValue,
  onChangeItems,
  onChangeTax,
  onChangeService,
  onChangeDiscountType,
  onChangeDiscountValue,
}) => {
  const { t, formatMoney } = useApp();
  const allMemberIds = members.map((m) => m.id!).filter(Boolean);
  const [openDiscountIds, setOpenDiscountIds] = useState<Record<string, boolean>>({});

  const totals = computeItemizedTotals(
    items,
    Number(taxPercent) || 0,
    Number(servicePercent) || 0,
    Number(discountValue) || 0,
    undefined,
    discountType
  );

  const handleAddItem = () => {
    onChangeItems([
      ...items,
      {
        id: `item-${Date.now()}-${items.length}`,
        name: '',
        price: 0,
        memberIds: allMemberIds.length > 0 ? [allMemberIds[0]] : [],
      },
    ]);
  };

  const updateItem = (idx: number, patch: Partial<ExpenseItem>) => {
    onChangeItems(items.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
  };

  const toggleItemMember = (idx: number, memberId: number) => {
    const current = items[idx].memberIds;
    const next = current.includes(memberId)
      ? current.filter((id) => id !== memberId)
      : [...current, memberId];
    updateItem(idx, { memberIds: next });
  };

  const removeItem = (idx: number) => {
    onChangeItems(items.filter((_, i) => i !== idx));
  };

  const renderUnitToggle = (
    activeType: DiscountType,
    onSelect: (next: DiscountType) => void
  ) => (
    <div
      className="inline-flex p-0.5 rounded-[var(--radius-sm)] shrink-0"
      style={{ background: 'var(--bg-subtle)' }}
    >
      {(['amount', 'percent'] as const).map((mode) => {
        const active = activeType === mode;
        return (
          <button
            key={mode}
            type="button"
            onClick={() => onSelect(mode)}
            className="h-7 px-2.5 rounded-[6px] text-xs font-bold cursor-pointer transition-colors"
            style={{
              background: active ? 'var(--brand-primary)' : 'transparent',
              color: active ? 'var(--brand-on-primary)' : 'var(--text-muted)',
            }}
          >
            {mode === 'amount' ? 'Rp' : '%'}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-3">
      {/* Item rows */}
      <div className="space-y-2.5">
        {items.map((item, idx) => {
          const itemDiscType = item.discountType ?? 'amount';
          const showItemDisc =
            Boolean(openDiscountIds[item.id]) || (item.discountValue ?? 0) > 0;

          return (
            <div
              key={item.id}
              className="p-3 rounded-[var(--radius-md)] border space-y-2.5"
              style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
            >
              {/* Row 1: Full-width Item Name + Remove */}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  className="field-input flex-1 min-w-0 h-11"
                  value={item.name}
                  onChange={(e) => updateItem(idx, { name: e.target.value })}
                  placeholder={t('itemNamePlaceholder')}
                />
                {items.length > 1 && (
                  <IconButton
                    size="sm"
                    variant="ghost"
                    aria-label={t('delete')}
                    onClick={() => removeItem(idx)}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </IconButton>
                )}
              </div>

              {/* Row 2: Full-width Price Input */}
              <CurrencyInput
                className="h-11"
                prefix="Rp"
                value={item.price ? String(item.price) : ''}
                onChange={(raw) => updateItem(idx, { price: raw ? Number(raw) : 0 })}
                placeholder={t('itemPricePlaceholder')}
              />

              {/* Optional Per-Item Discount Row */}
              {showItemDisc ? (
                <div className="flex items-center gap-2">
                  {itemDiscType === 'amount' ? (
                    <CurrencyInput
                      className="flex-1 min-w-0 h-10"
                      value={item.discountValue ? String(item.discountValue) : ''}
                      onChange={(raw) =>
                        updateItem(idx, { discountValue: raw ? Number(raw) : 0 })
                      }
                      placeholder={`${t('itemDiscount')} (Rp)`}
                    />
                  ) : (
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={100}
                      className="field-input flex-1 min-w-0 h-10 tabular-nums-strict"
                      value={item.discountValue || ''}
                      onChange={(e) =>
                        updateItem(idx, {
                          discountValue: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      placeholder={`${t('itemDiscount')} (%)`}
                    />
                  )}
                  {renderUnitToggle(itemDiscType, (next) => {
                    if (next === itemDiscType) return;
                    const converted = convertDiscountValue(
                      item.price,
                      itemDiscType,
                      item.discountValue ?? 0,
                      next
                    );
                    updateItem(idx, { discountType: next, discountValue: converted });
                  })}
                  <IconButton
                    size="sm"
                    variant="ghost"
                    aria-label="Hapus diskon item"
                    onClick={() => {
                      updateItem(idx, { discountValue: 0 });
                      setOpenDiscountIds((prev) => ({ ...prev, [item.id]: false }));
                    }}
                  >
                    <X className="w-3.5 h-3.5" />
                  </IconButton>
                </div>
              ) : null}

              {/* Row 3: Member Chips + Per-item discount trigger */}
              <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
                <div className="flex flex-wrap gap-1.5">
                  {members.map((m) => {
                    const selected = m.id !== undefined && item.memberIds.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => m.id !== undefined && toggleItemMember(idx, m.id)}
                        className="min-h-[34px] px-3 py-1 rounded-[var(--radius-sm)] text-xs font-semibold cursor-pointer transition-colors"
                        style={{
                          background: selected ? 'var(--brand-primary)' : 'var(--bg-surface)',
                          color: selected ? 'var(--brand-on-primary)' : 'var(--text-secondary)',
                          border: `1px solid ${
                            selected ? 'var(--brand-primary)' : 'var(--border-subtle)'
                          }`,
                        }}
                      >
                        {m.name}
                      </button>
                    );
                  })}
                </div>

                {!showItemDisc && (
                  <button
                    type="button"
                    onClick={() => setOpenDiscountIds((prev) => ({ ...prev, [item.id]: true }))}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-1 rounded-[var(--radius-sm)] cursor-pointer hover:opacity-80"
                    style={{ color: 'var(--brand-primary)', background: 'var(--brand-primary-soft)' }}
                  >
                    <Tag className="w-3 h-3" />
                    <span>+ {t('itemDiscount')}</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={handleAddItem}
        className="w-full h-11 rounded-[var(--radius-md)] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        style={{
          background: 'var(--brand-primary-soft)',
          color: 'var(--brand-primary)',
        }}
      >
        <Plus className="w-3.5 h-3.5" />
        <span>{t('addItem').replace('+ ', '')}</span>
      </button>

      {/* Tax, Service, Global Discount (Rp / %) */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="field-group">
          <label className="field-label">{t('taxPercent')}</label>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            className="field-input h-11 tabular-nums-strict"
            value={taxPercent}
            onChange={(e) => onChangeTax(e.target.value)}
            placeholder="0"
          />
        </div>
        <div className="field-group">
          <label className="field-label">{t('servicePercent')}</label>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            className="field-input h-11 tabular-nums-strict"
            value={servicePercent}
            onChange={(e) => onChangeService(e.target.value)}
            placeholder="0"
          />
        </div>
        <div className="field-group col-span-2">
          <div className="flex items-center justify-between gap-2">
            <label className="field-label inline-flex items-center gap-1">
              <Percent className="w-3 h-3" aria-hidden="true" />
              <span>{t('discountRp')}</span>
            </label>
            {renderUnitToggle(discountType, (next) => {
              if (next === discountType) return;
              const converted = convertDiscountValue(
                totals.subtotal,
                discountType,
                Number(discountValue) || 0,
                next
              );
              onChangeDiscountType(next);
              onChangeDiscountValue(converted > 0 ? String(converted) : '');
            })}
          </div>
          {discountType === 'amount' ? (
            <CurrencyInput
              className="h-11"
              prefix="Rp"
              value={discountValue}
              onChange={onChangeDiscountValue}
              placeholder="0"
            />
          ) : (
            <input
              type="number"
              inputMode="decimal"
              min={0}
              max={100}
              className="field-input h-11 tabular-nums-strict"
              value={discountValue}
              onChange={(e) => onChangeDiscountValue(e.target.value)}
              placeholder="0 %"
            />
          )}
        </div>
      </div>

      {/* Lightweight live total summary */}
      <div
        className="p-3 rounded-[var(--radius-md)] border text-xs space-y-1"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex justify-between" style={{ color: 'var(--text-muted)' }}>
          <span>{t('subtotal')}</span>
          <span className="tabular-nums-strict">{formatMoney(totals.grossSubtotal)}</span>
        </div>
        {totals.itemDiscountsTotal > 0 && (
          <div className="flex justify-between" style={{ color: 'var(--status-success)' }}>
            <span>{t('itemDiscountsTotal')}</span>
            <span className="tabular-nums-strict">−{formatMoney(totals.itemDiscountsTotal)}</span>
          </div>
        )}
        {totals.discount > 0 && (
          <div className="flex justify-between" style={{ color: 'var(--status-success)' }}>
            <span>
              {t('discountRp')}
              {discountType === 'percent' && Number(discountValue) > 0
                ? ` (${discountValue}%)`
                : ''}
            </span>
            <span className="tabular-nums-strict">−{formatMoney(totals.discount)}</span>
          </div>
        )}
        {(totals.serviceAmount > 0 || totals.taxAmount > 0) && (
          <div className="flex justify-between" style={{ color: 'var(--text-muted)' }}>
            <span>Service + Pajak</span>
            <span className="tabular-nums-strict">
              +{formatMoney(totals.serviceAmount + totals.taxAmount)}
            </span>
          </div>
        )}
        <div
          className="flex justify-between font-bold pt-1.5 border-t text-sm"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
        >
          <span>{t('grandTotal')}</span>
          <span className="tabular-nums-strict" style={{ color: 'var(--brand-primary)' }}>
            {formatMoney(totals.grandTotal)}
          </span>
        </div>
      </div>
    </div>
  );
};
