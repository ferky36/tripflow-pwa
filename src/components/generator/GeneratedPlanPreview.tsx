import React, { useState } from 'react';
import { m } from 'motion/react';
import {
  CheckCircle2,
  ChevronDown,
  MapPin,
  Package,
  RefreshCw,
  Trash2,
  Wallet,
} from 'lucide-react';
import { getStaggerTransition } from '../../motion/presets';
import { useApp } from '../../context/AppContext';
import type { GeneratedPlan } from '../../utils/offlineGenerator';
import { AnimatedCheckbox, AppButton, AppCard, FormField, IconButton } from '../ui';

function scrollChipToCenter(el: HTMLElement | null) {
  el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
}

interface GeneratedPlanPreviewProps {
  plan: GeneratedPlan;
  tripName: string;
  onTripNameChange: (next: string) => void;
  startDate: string;
  isStale: boolean;
  includePacking: boolean;
  onIncludePackingChange: (next: boolean) => void;
  applying: boolean;
  embedded?: boolean;
  onRefreshDraft: () => void;
  onRegenerate: () => void;
  onRemoveActivity: (dayNumber: number, title: string, time: string) => void;
  onApply: () => void;
}

export const GeneratedPlanPreview: React.FC<GeneratedPlanPreviewProps> = ({
  plan,
  tripName,
  onTripNameChange,
  startDate,
  isStale,
  includePacking,
  onIncludePackingChange,
  applying,
  embedded = false,
  onRefreshDraft,
  onRegenerate,
  onRemoveActivity,
  onApply,
}) => {
  const { t, lang, formatMoney } = useApp();
  const [activeDay, setActiveDay] = useState(1);
  const [budgetExpanded, setBudgetExpanded] = useState(false);
  const [packingExpanded, setPackingExpanded] = useState(false);

  const safeDay = Math.min(activeDay, plan.daysCount);
  const dayItems = plan.activities.filter((a) => a.dayNumber === safeDay);

  const content = (
    <>
      {/* Stale Notice */}
      {isStale && (
        <div
          className="rounded-[var(--radius-md)] px-3 py-2 flex items-center justify-between gap-2 text-xs"
          style={{
            background: 'var(--status-warning-soft)',
            color: 'var(--status-warning)',
          }}
        >
          <span className="font-medium">{t('draftOutdatedNotice')}</span>
          <button
            type="button"
            onClick={onRefreshDraft}
            className="font-bold underline shrink-0 cursor-pointer"
          >
            {t('refreshDraftBtn')}
          </button>
        </div>
      )}

      {/* Header + Editable Trip Name */}
      <div className="space-y-3">
        {!embedded && (
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold" style={{ color: 'var(--brand-primary)' }}>
                {lang === 'id' ? 'Draf Siap Diterapkan' : 'Draft Ready to Apply'}
              </p>
              <p className="text-xs mt-0.5 tabular-nums-strict" style={{ color: 'var(--text-muted)' }}>
                {startDate} • {plan.style}
              </p>
            </div>
            <AppButton
              size="sm"
              variant="secondary"
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
              onClick={onRegenerate}
            >
              {t('regenerateBtn')}
            </AppButton>
          </div>
        )}

        <FormField label={t('draftTripNameLabel')}>
          <input
            type="text"
            className="field-input"
            value={tripName}
            onChange={(e) => onTripNameChange(e.target.value)}
            placeholder={plan.tripName}
          />
        </FormField>
      </div>

      {/* Mini Bento Summary */}
      <div className="grid grid-cols-3 gap-2">
        <div
          className="rounded-[var(--radius-md)] p-2.5 border"
          style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
        >
          <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {lang === 'id' ? 'Jadwal' : 'Schedule'}
          </p>
          <p className="text-xs font-bold mt-0.5 tabular-nums-strict">
            {plan.daysCount} {t('days')} • {plan.activities.length}
          </p>
        </div>
        <div
          className="rounded-[var(--radius-md)] p-2.5 border"
          style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
        >
          <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {lang === 'id' ? 'Est. Budget' : 'Est. Budget'}
          </p>
          <p className="text-xs font-bold mt-0.5 tabular-nums-strict truncate">
            {formatMoney(plan.budgetTarget)}
          </p>
        </div>
        <div
          className="rounded-[var(--radius-md)] p-2.5 border"
          style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
        >
          <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {lang === 'id' ? 'Peserta' : 'Travelers'}
          </p>
          <p className="text-xs font-bold mt-0.5 tabular-nums-strict">
            {plan.travelers} {t('people')}
          </p>
        </div>
      </div>

      {/* Collapsible Budget Breakdown Template */}
      <div
        className="rounded-[var(--radius-md)] border p-3 space-y-2"
        style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
      >
        <button
          type="button"
          onClick={() => setBudgetExpanded((prev) => !prev)}
          className="w-full flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer text-left"
          style={{ color: 'var(--text-primary)' }}
        >
          <span className="flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--brand-primary)' }} />
            <span>
              {lang === 'id' ? 'Rincian Estimasi Biaya' : 'Estimated Cost Breakdown'}
            </span>
          </span>
          <ChevronDown
            className={`w-4 h-4 transition-transform duration-200 ${
              budgetExpanded ? 'rotate-180' : ''
            }`}
            style={{ color: 'var(--text-muted)' }}
          />
        </button>

        <div
          className={`grid transition-[grid-template-rows,opacity] duration-250 ease-out ${
            budgetExpanded
              ? 'grid-rows-[1fr] opacity-100'
              : 'grid-rows-[0fr] opacity-0 pointer-events-none'
          }`}
        >
          <div className="overflow-hidden min-h-0">
            <div className="space-y-1.5 pt-1 text-xs">
              {[
                {
                  label: lang === 'id' ? 'Akomodasi / Hotel' : 'Lodging / Hotel',
                  amount: plan.budgetBreakdown.accommodation,
                },
                {
                  label: lang === 'id' ? 'Wisata & Tiket' : 'Attractions & Tickets',
                  amount: plan.budgetBreakdown.activities,
                },
                {
                  label: lang === 'id' ? 'Kuliner & Makan' : 'Food & Dining',
                  amount: plan.budgetBreakdown.culinary,
                },
                {
                  label: lang === 'id' ? 'Transport Lokal' : 'Local Transport',
                  amount: plan.budgetBreakdown.transport,
                },
                ...(plan.originTravel && plan.originTravel.tollCost > 0
                  ? [
                      {
                        label: lang === 'id' ? 'Estimasi Tol (PP)' : 'Est. Toll (Round-trip)',
                        amount: plan.originTravel.tollCost,
                      },
                    ]
                  : []),
                ...(plan.originTravel && plan.originTravel.fuelCost > 0
                  ? [
                      {
                        label: lang === 'id' ? 'Estimasi Bensin (PP)' : 'Est. Fuel (Round-trip)',
                        amount: plan.originTravel.fuelCost,
                      },
                    ]
                  : []),
                ...(plan.originTravel && plan.originTravel.ticketCost > 0
                  ? [
                      {
                        label:
                          lang === 'id'
                            ? `Tiket PP (${plan.originTravel.origin} ↔ ${plan.destination})`
                            : `Round-trip Fare (${plan.originTravel.origin} ↔ ${plan.destination})`,
                        amount: plan.originTravel.ticketCost,
                      },
                    ]
                  : []),
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-2">
                  <span style={{ color: 'var(--text-secondary)' }}>{row.label}</span>
                  <span className="font-semibold tabular-nums-strict">
                    {formatMoney(row.amount)}
                  </span>
                </div>
              ))}
              {plan.originTravel && plan.originTravel.summary && (
                <div
                  className="pt-1.5 mt-1 border-t flex items-start justify-between gap-2 text-[11px]"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                >
                  <span className="leading-snug">{plan.originTravel.summary}</span>
                  <span
                    className="shrink-0 px-1.5 py-0.5 rounded-[var(--radius-sm)] text-[10px] font-semibold"
                    style={{ background: 'var(--bg-surface)', color: 'var(--text-secondary)' }}
                  >
                    {plan.originTravel.source === 'gemini'
                      ? 'Google Search'
                      : plan.originTravel.source === 'groq'
                        ? 'AI Est.'
                        : lang === 'id'
                          ? 'Est. Lokal'
                          : 'Local Est.'}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Auto-center Day Selector Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
        {Array.from({ length: plan.daysCount }, (_, i) => i + 1).map((d) => {
          const count = plan.activities.filter((a) => a.dayNumber === d).length;
          const active = safeDay === d;
          return (
            <button
              key={d}
              type="button"
              onClick={(e) => {
                setActiveDay(d);
                scrollChipToCenter(e.currentTarget);
              }}
              className="px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer transition-colors"
              style={{
                background: active ? 'var(--brand-primary)' : 'var(--bg-subtle)',
                color: active ? 'var(--brand-on-primary)' : 'var(--text-secondary)',
              }}
            >
              {t('dayLabel')} {d} ({count})
            </button>
          );
        })}
      </div>

      {/* Selected Day Activities */}
      <div className="space-y-2">
        {dayItems.length === 0 ? (
          <div
            className="rounded-[var(--radius-md)] p-4 text-center text-xs"
            style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
          >
            {t('draftEmptyDay')}
          </div>
        ) : (
          dayItems.map((item, idx) => (
            <m.div
              key={`${safeDay}-${item.time}-${item.title}-${idx}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={getStaggerTransition(idx)}
              className="rounded-[var(--radius-md)] p-3 border flex items-start justify-between gap-2.5"
              style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className="px-2 py-0.5 rounded-[var(--radius-sm)] text-[11px] font-bold tabular-nums-strict"
                    style={{
                      background: 'var(--brand-primary-soft)',
                      color: 'var(--brand-primary)',
                    }}
                  >
                    {item.time}
                  </span>
                  <span
                    className="px-1.5 py-0.5 rounded-[var(--radius-sm)] text-[10px] font-semibold"
                    style={{ background: 'var(--bg-surface)', color: 'var(--text-secondary)' }}
                  >
                    {item.category}
                  </span>
                  {item.estimatedCost > 0 && (
                    <span
                      className="text-[11px] font-medium tabular-nums-strict"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      ~{formatMoney(item.estimatedCost)}
                    </span>
                  )}
                </div>
                <p className="text-sm font-bold leading-snug">{item.title}</p>
                <p
                  className="text-xs flex items-center gap-1 truncate"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.location}</span>
                </p>
              </div>
              <IconButton
                size="sm"
                variant="ghost"
                aria-label={t('delete')}
                onClick={() => onRemoveActivity(safeDay, item.title, item.time)}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </IconButton>
            </m.div>
          ))
        )}
      </div>

      {/* Collapsible Auto Packing List Preview (GPU-friendly CSS Grid transition) */}
      <div
        className="rounded-[var(--radius-md)] border p-3 space-y-2"
        style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <AnimatedCheckbox
              checked={includePacking}
              aria-label={t('draftIncludePacking')}
              onChange={onIncludePackingChange}
            />
            <button
              type="button"
              onClick={() => setPackingExpanded((prev) => !prev)}
              className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer text-left"
              style={{ color: 'var(--text-primary)' }}
            >
              <Package className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--brand-primary)' }} />
              <span>
                {t('draftIncludePacking')} ({plan.packingItems.length})
              </span>
            </button>
          </div>
          <button
            type="button"
            aria-label="Toggle packing preview"
            onClick={() => setPackingExpanded((prev) => !prev)}
            className="p-1 rounded cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-200 ${
                packingExpanded ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>

        <div
          className={`grid transition-[grid-template-rows,opacity] duration-250 ease-out ${
            packingExpanded
              ? 'grid-rows-[1fr] opacity-100'
              : 'grid-rows-[0fr] opacity-0 pointer-events-none'
          }`}
        >
          <div className="overflow-hidden min-h-0">
            <div className="flex flex-wrap gap-1.5 pt-1">
              {plan.packingItems.map((p) => (
                <span
                  key={p.text}
                  className="px-2 py-1 rounded-[var(--radius-sm)] text-[11px] font-medium"
                  style={{
                    background: 'var(--bg-surface)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {p.text}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Primary Apply CTA (hidden when embedded in sheet with sticky footer) */}
      {!embedded && (
        <AppButton
          fullWidth
          size="lg"
          loading={applying}
          disabled={plan.activities.length === 0}
          leftIcon={<CheckCircle2 className="w-4 h-4" />}
          onClick={onApply}
        >
          {t('applyTripBtn')}
        </AppButton>
      )}
    </>
  );

  if (embedded) {
    return <div className="space-y-4">{content}</div>;
  }

  return (
    <AppCard variant="elevated" className="space-y-4">
      {content}
    </AppCard>
  );
};
