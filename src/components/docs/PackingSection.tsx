import React, { useMemo, useState } from 'react';
import { m } from 'motion/react';
import { Check, Package, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { getStaggerTransition } from '../../motion/presets';
import { db } from '../../db/database';
import { useApp } from '../../context/AppContext';
import type { PackingCategory, PackingItem } from '../../types/models';
import { triggerHapticLight } from '../../platform/safeArea';
import {
  AnimatedCheckbox,
  AppButton,
  AppCard,
  EmptyState,
  IconButton,
  ProgressIndicator,
} from '../ui';

const PACKING_CATS: PackingCategory[] = [
  'Dokumen',
  'Pakaian',
  'Elektronik',
  'Kesehatan',
  'Pribadi',
  'Umum',
];

const QUICK_SUGGESTIONS: Array<{ textId: string; textEn: string; category: PackingCategory }> = [
  { textId: 'KTP / Paspor', textEn: 'ID Card / Passport', category: 'Dokumen' },
  { textId: 'Charger & Powerbank', textEn: 'Charger & Powerbank', category: 'Elektronik' },
  { textId: 'Obat Pribadi & P3K', textEn: 'Personal Medicine', category: 'Kesehatan' },
  { textId: 'Baju Ganti & Jaket', textEn: 'Extra Clothes & Jacket', category: 'Pakaian' },
  { textId: 'Toiletries & Sunblock', textEn: 'Toiletries & Sunscreen', category: 'Pribadi' },
  { textId: 'Payung / Jas Hujan', textEn: 'Umbrella / Raincoat', category: 'Umum' },
];

function scrollChipToCenter(el: HTMLElement | null) {
  el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
}

interface PackingSectionProps {
  tripId: number;
  items: PackingItem[];
  onDeleteItem: (item: PackingItem) => void;
}

export const PackingSection: React.FC<PackingSectionProps> = ({
  tripId,
  items,
  onDeleteItem,
}) => {
  const { t, lang, showToast } = useApp();
  const [newText, setNewText] = useState('');
  const [newCat, setNewCat] = useState<PackingCategory>('Umum');
  const [filterCat, setFilterCat] = useState<PackingCategory | 'all'>('all');

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editText, setEditText] = useState('');
  const [editCat, setEditCat] = useState<PackingCategory>('Umum');

  const doneCount = items.filter((i) => i.done).length;
  const pct = items.length > 0 ? Math.round((doneCount / items.length) * 100) : 0;

  const activeFilter: PackingCategory | 'all' =
    filterCat === 'all' || items.some((i) => i.category === filterCat) ? filterCat : 'all';

  const filteredItems = useMemo(() => {
    const base = activeFilter === 'all' ? items : items.filter((i) => i.category === activeFilter);
    return [...base].sort((a, b) => Number(a.done) - Number(b.done));
  }, [items, activeFilter]);

  const remainingSuggestions = useMemo(() => {
    const existing = new Set(items.map((i) => i.text.trim().toLowerCase()));
    return QUICK_SUGGESTIONS.filter((s) => {
      const label = lang === 'id' ? s.textId : s.textEn;
      return !existing.has(label.toLowerCase());
    });
  }, [items, lang]);

  const handleAdd = async (textOverride?: string, catOverride?: PackingCategory) => {
    const clean = (textOverride ?? newText).trim();
    if (!clean) return;
    await db.packingItems.add({
      tripId,
      text: clean,
      category: catOverride ?? newCat,
      done: false,
    });
    if (!textOverride) setNewText('');
    triggerHapticLight();
    showToast(lang === 'id' ? 'Ditambahkan ke packing list' : 'Added to packing list', 'success');
  };

  const handleToggle = async (id: number, nextDone: boolean) => {
    await db.packingItems.update(id, { done: nextDone });
    triggerHapticLight();
  };

  const handleSaveEdit = async (id: number) => {
    const clean = editText.trim();
    if (!clean) return;
    await db.packingItems.update(id, { text: clean, category: editCat });
    setEditingId(null);
    showToast(lang === 'id' ? 'Item diperbarui' : 'Item updated', 'success');
  };

  const handleResetChecked = async () => {
    const checkedIds = items.filter((i) => i.done && i.id).map((i) => i.id!);
    if (checkedIds.length === 0) return;
    await db.transaction('rw', db.packingItems, async () => {
      for (const id of checkedIds) {
        await db.packingItems.update(id, { done: false });
      }
    });
    showToast(lang === 'id' ? 'Semua centang direset' : 'All checks reset', 'info');
  };

  return (
    <div className="space-y-3.5">
      {/* Progress Card */}
      <AppCard variant="outlined" className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-xs font-bold">
          <span>{t('prepProgress')}</span>
          <div className="flex items-center gap-2">
            <span className="tabular-nums-strict" style={{ color: 'var(--brand-primary)' }}>
              {doneCount} / {items.length} {t('ready')}
            </span>
            {doneCount > 0 && (
              <button
                type="button"
                onClick={handleResetChecked}
                className="inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer hover:opacity-80"
                style={{ color: 'var(--text-muted)' }}
              >
                <RotateCcw className="w-3 h-3" />
                <span>{t('resetChecked')}</span>
              </button>
            )}
          </div>
        </div>
        <ProgressIndicator value={pct} label={t('prepProgress')} />
      </AppCard>

      {/* Quick Add Card (Clearly separated from Filter Strip) */}
      <AppCard variant="outlined" padding="sm" className="space-y-2.5">
        <div className="flex gap-2">
          <input
            type="text"
            className="field-input flex-1"
            value={newText}
            onChange={(e) => setNewText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleAdd();
            }}
            placeholder={t('addPackingPlaceholder')}
          />
          <AppButton onClick={() => void handleAdd()} className="shrink-0">
            {t('addActivity')}
          </AppButton>
        </div>

        <div className="space-y-1.5">
          <span className="block text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            {t('packingCategoryLabel')}
          </span>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            {PACKING_CATS.map((c) => {
              const active = newCat === c;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={(e) => {
                    setNewCat(c);
                    scrollChipToCenter(e.currentTarget);
                  }}
                  className="px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-semibold shrink-0 cursor-pointer transition-colors"
                  style={{
                    background: active ? 'var(--brand-primary-soft)' : 'var(--bg-subtle)',
                    color: active ? 'var(--brand-primary)' : 'var(--text-secondary)',
                    border: `1px solid ${active ? 'var(--brand-primary)' : 'transparent'}`,
                  }}
                >
                  {c}
                </button>
              );
            })}
          </div>
        </div>
      </AppCard>

      {/* 1-Tap Quick Suggestions (only when useful & items remaining) */}
      {remainingSuggestions.length > 0 && items.length < 6 && (
        <div className="space-y-1.5">
          <span className="block text-[11px] font-semibold px-0.5" style={{ color: 'var(--text-muted)' }}>
            {t('quickAddSuggestions')}
          </span>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            {remainingSuggestions.map((s) => {
              const label = lang === 'id' ? s.textId : s.textEn;
              return (
                <button
                  key={s.textId}
                  type="button"
                  onClick={() => void handleAdd(label, s.category)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium shrink-0 cursor-pointer border transition-colors hover:opacity-85"
                  style={{
                    background: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <Plus className="w-3 h-3" style={{ color: 'var(--brand-primary)' }} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Category Filter Strip (Auto-center) */}
      {items.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1">
          <button
            type="button"
            onClick={(e) => {
              setFilterCat('all');
              scrollChipToCenter(e.currentTarget);
            }}
            className="px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer transition-colors"
            style={{
              background: activeFilter === 'all' ? 'var(--brand-primary)' : 'var(--bg-subtle)',
              color: activeFilter === 'all' ? 'var(--brand-on-primary)' : 'var(--text-secondary)',
            }}
          >
            {t('allCategories')} ({items.length})
          </button>
          {PACKING_CATS.map((c) => {
            const count = items.filter((i) => i.category === c).length;
            if (count === 0) return null;
            const active = activeFilter === c;
            return (
              <button
                key={c}
                type="button"
                onClick={(e) => {
                  setFilterCat(c);
                  scrollChipToCenter(e.currentTarget);
                }}
                className="px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer transition-colors"
                style={{
                  background: active ? 'var(--brand-primary)' : 'var(--bg-subtle)',
                  color: active ? 'var(--brand-on-primary)' : 'var(--text-secondary)',
                }}
              >
                {c} ({count})
              </button>
            );
          })}
        </div>
      )}

      {/* Items List */}
      {filteredItems.length === 0 ? (
        <EmptyState
          icon={<Package className="w-7 h-7" />}
          title={lang === 'id' ? 'Belum ada barang bawaan' : 'No packing items yet'}
          description={
            lang === 'id'
              ? 'Tambahkan dokumen, pakaian, atau obat-obatan agar tidak ada yang tertinggal.'
              : 'Add documents, clothing, or essentials so nothing gets left behind.'
          }
        />
      ) : (
        <div className="space-y-2">
          {filteredItems.map((item, idx) => {
            const isEditing = editingId === item.id;
            return (
              <m.div
                key={`${activeFilter}-${item.id}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={getStaggerTransition(idx)}
                onClick={() => {
                  if (!isEditing && item.id) void handleToggle(item.id, !item.done);
                }}
                className="rounded-[var(--radius-lg)] p-3 border flex items-center justify-between gap-2.5 cursor-pointer transition-colors"
                style={{
                  background: item.done ? 'var(--bg-subtle)' : 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {isEditing && item.id ? (
                  <div
                    className="flex flex-col gap-2 w-full"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        className="field-input flex-1 !h-10"
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void handleSaveEdit(item.id!);
                        }}
                        autoFocus
                      />
                      <IconButton
                        size="sm"
                        variant="primary"
                        aria-label="Simpan"
                        onClick={() => void handleSaveEdit(item.id!)}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </IconButton>
                      <IconButton
                        size="sm"
                        variant="ghost"
                        aria-label={t('cancel')}
                        onClick={() => setEditingId(null)}
                      >
                        <X className="w-3.5 h-3.5" />
                      </IconButton>
                    </div>
                    <div className="flex gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                      {PACKING_CATS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={(e) => {
                            setEditCat(c);
                            scrollChipToCenter(e.currentTarget);
                          }}
                          className="px-2.5 py-1 rounded text-xs font-semibold shrink-0 cursor-pointer"
                          style={{
                            background:
                              editCat === c ? 'var(--brand-primary)' : 'var(--bg-surface)',
                            color:
                              editCat === c ? 'var(--brand-on-primary)' : 'var(--text-secondary)',
                          }}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-3 min-w-0">
                      <AnimatedCheckbox
                        checked={item.done}
                        aria-label={item.text}
                        onChange={(next) => item.id && void handleToggle(item.id, next)}
                      />
                      <span
                        className={`text-sm font-medium truncate transition-opacity ${
                          item.done ? 'line-through opacity-55' : ''
                        }`}
                      >
                        {item.text}
                      </span>
                    </div>
                    <div
                      className="flex items-center gap-1 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span
                        className="text-[11px] font-semibold px-2 py-0.5 rounded-[var(--radius-sm)] mr-0.5"
                        style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
                      >
                        {item.category}
                      </span>
                      {item.id && (
                        <IconButton
                          size="sm"
                          variant="ghost"
                          aria-label={t('editPackingItem')}
                          onClick={() => {
                            setEditingId(item.id!);
                            setEditText(item.text);
                            setEditCat(item.category);
                          }}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </IconButton>
                      )}
                      {item.id && (
                        <IconButton
                          size="sm"
                          variant="ghost"
                          aria-label={t('delete')}
                          onClick={() => onDeleteItem(item)}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </IconButton>
                      )}
                    </div>
                  </>
                )}
              </m.div>
            );
          })}
        </div>
      )}
    </div>
  );
};
