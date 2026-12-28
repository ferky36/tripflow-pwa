import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Compass,
  Minus,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { db } from '../../db/database';
import { useApp } from '../../context/AppContext';
import { triggerHapticLight } from '../../platform/safeArea';
import {
  computeBudgetBreakdown,
  estimateBudgetTarget,
  generateOfflineItinerary,
  POPULAR_DESTINATIONS,
  type GeneratedPlan,
  type TravelStyle,
} from '../../utils/offlineGenerator';
import { BottomSheet } from '../BottomSheet';
import { AppButton, FormField } from '../ui';
import { GeneratedPlanPreview } from './GeneratedPlanPreview';
import { PlanProcessingView } from './PlanProcessingView';

const STYLE_OPTIONS: Array<{
  value: TravelStyle;
  labelId: string;
  descId: string;
  labelEn: string;
  descEn: string;
}> = [
  {
    value: 'Eksplorasi & Kuliner',
    labelId: 'Eksplorasi & Kuliner',
    descId: '3 spot/hari • Ikonik & lokal',
    labelEn: 'Explore & Culinary',
    descEn: '3 stops/day • Local icons',
  },
  {
    value: 'Santai & Healing',
    labelId: 'Santai & Healing',
    descId: '2 spot/hari • Mulai 10:00',
    labelEn: 'Relax & Healing',
    descEn: '2 stops/day • Slow pace',
  },
  {
    value: 'Hemat / Backpacker',
    labelId: 'Hemat / Backpacker',
    descId: '3 spot/hari • Ramah budget',
    labelEn: 'Budget / Backpacker',
    descEn: '3 stops/day • Cost-friendly',
  },
  {
    value: 'Keluarga & Anak',
    labelId: 'Keluarga & Anak',
    descId: '3 spot/hari • Ramah anak',
    labelEn: 'Family & Kids',
    descEn: '3 stops/day • Kid-friendly',
  },
];

function scrollChipToCenter(el: HTMLElement | null) {
  el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
}

interface AutoPlanSheetProps {
  open: boolean;
  onClose: () => void;
  onApplied: () => void;
}

export const AutoPlanSheet: React.FC<AutoPlanSheetProps> = ({
  open,
  onClose,
  onApplied,
}) => {
  const { t, setActiveTripId, showToast, lang } = useApp();
  const [step, setStep] = useState<'configure' | 'processing' | 'preview'>('configure');

  const [destination, setDestination] = useState('Bali');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [days, setDays] = useState(3);
  const [travelers, setTravelers] = useState(2);
  const [style, setStyle] = useState<TravelStyle>('Eksplorasi & Kuliner');

  const [variationSeed, setVariationSeed] = useState(0);
  const [plan, setPlan] = useState<GeneratedPlan | null>(null);
  const [draftTripName, setDraftTripName] = useState('');
  const [includePacking, setIncludePacking] = useState(true);
  const [applying, setApplying] = useState(false);

  const runGenerate = (nextSeed: number, withProcessing = false) => {
    const result = generateOfflineItinerary(destination, days, travelers, style, nextSeed);
    setVariationSeed(nextSeed);
    setPlan(result);
    setDraftTripName(result.tripName);
    triggerHapticLight();

    if (withProcessing) {
      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      setStep('processing');
      window.setTimeout(() => {
        setStep('preview');
        triggerHapticLight();
      }, reducedMotion ? 220 : 1200);
    } else {
      setStep('preview');
    }
  };

  const handleRemoveDraftActivity = (dayNumber: number, itemTitle: string, itemTime: string) => {
    setPlan((prev) => {
      if (!prev) return null;
      const nextActivities = prev.activities.filter(
        (a) => !(a.dayNumber === dayNumber && a.title === itemTitle && a.time === itemTime)
      );
      return {
        ...prev,
        activities: nextActivities,
        budgetBreakdown: computeBudgetBreakdown(
          nextActivities,
          prev.daysCount,
          prev.travelers,
          prev.style
        ),
        budgetTarget: estimateBudgetTarget(
          nextActivities,
          prev.daysCount,
          prev.style,
          prev.travelers
        ),
      };
    });
  };

  const handleApplyTrip = async () => {
    if (!plan || plan.activities.length === 0) return;
    setApplying(true);
    try {
      const finalName = draftTripName.trim() || plan.tripName;
      const tripId = await db.trips.add({
        name: finalName,
        destination: plan.destination,
        startDate,
        daysCount: plan.daysCount,
        budgetTarget: plan.budgetTarget,
        createdAt: Date.now(),
      });

      const colors = ['#0D9488', '#EA580C', '#0284C7', '#059669', '#D97706'];
      await db.members.bulkAdd(
        Array.from({ length: plan.travelers }, (_, i) => ({
          tripId,
          name:
            i === 0
              ? lang === 'id'
                ? 'Saya'
                : 'Me'
              : `${lang === 'id' ? 'Teman' : 'Friend'} ${i}`,
          color: colors[i % colors.length],
        }))
      );
      await db.activities.bulkAdd(plan.activities.map((a) => ({ ...a, tripId })));

      if (includePacking && plan.packingItems.length > 0) {
        await db.packingItems.bulkAdd(
          plan.packingItems.map((p) => ({
            tripId,
            text: p.text,
            category: p.category,
            done: false,
          }))
        );
      }

      setActiveTripId(tripId);
      setStep('configure');
      triggerHapticLight();
      showToast(
        lang === 'id' ? `Trip "${finalName}" siap dipakai!` : `Trip "${finalName}" ready!`,
        'success'
      );
      onApplied();
    } finally {
      setApplying(false);
    }
  };

  const sheetTitle =
    step === 'preview'
      ? lang === 'id'
        ? 'Preview Rencana'
        : 'Itinerary Preview'
      : t('genTitle');

  const sheetFooter =
    step === 'processing' ? undefined : step === 'preview' && plan ? (
      <AppButton
        fullWidth
        size="lg"
        loading={applying}
        disabled={plan.activities.length === 0}
        leftIcon={<CheckCircle2 className="w-4 h-4" />}
        onClick={handleApplyTrip}
      >
        {t('applyTripBtn')}
      </AppButton>
    ) : (
      <AppButton
        fullWidth
        size="lg"
        leftIcon={<Compass className="w-4 h-4" />}
        onClick={() => runGenerate(0, true)}
      >
        {t('generateBtn')}
      </AppButton>
    );

  return (
    <BottomSheet open={open} onClose={onClose} title={sheetTitle} footer={sheetFooter}>
      {step === 'processing' ? (
        <PlanProcessingView
          destination={destination.trim() || 'Bali'}
          days={days}
          style={style}
        />
      ) : step === 'configure' ? (
        <div className="space-y-4 pt-1">
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {t('genDesc')}
          </p>

          {/* Popular Destinations (Horizontal auto-center strip) */}
          <div className="field-group">
            <span className="field-label">{t('popularDest')}</span>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
              {POPULAR_DESTINATIONS.map((dest) => {
                const active = destination.trim().toLowerCase() === dest.toLowerCase();
                return (
                  <button
                    key={dest}
                    type="button"
                    onClick={(e) => {
                      setDestination(dest);
                      scrollChipToCenter(e.currentTarget);
                    }}
                    className="px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer transition-colors focus-ring-visible"
                    style={{
                      background: active ? 'var(--brand-primary)' : 'var(--bg-subtle)',
                      color: active ? 'var(--brand-on-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    {dest}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Destination */}
          <FormField label={t('customDest')}>
            <input
              type="text"
              className="field-input"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder={t('welcomeDestPlaceholder')}
            />
          </FormField>

          {/* Start Date */}
          <FormField label={t('startDate')}>
            <input
              type="date"
              className="field-input"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </FormField>

          {/* Duration & Travelers */}
          <div className="grid grid-cols-2 gap-3">
            <div className="field-group">
              <span className="field-label">{t('durationDays')}</span>
              <div
                className="h-[44px] rounded-[var(--radius-md)] border flex items-center justify-between px-2"
                style={{ borderColor: 'var(--border-strong)', background: 'var(--app-input-bg)' }}
              >
                <button
                  type="button"
                  aria-label="Decrease days"
                  onClick={() => setDays((d) => Math.max(1, d - 1))}
                  className="w-8 h-8 rounded-[var(--radius-sm)] flex items-center justify-center cursor-pointer"
                  style={{ background: 'var(--bg-subtle)' }}
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="text-sm font-bold tabular-nums-strict">{days}</span>
                <button
                  type="button"
                  aria-label="Increase days"
                  onClick={() => setDays((d) => Math.min(14, d + 1))}
                  className="w-8 h-8 rounded-[var(--radius-sm)] flex items-center justify-center cursor-pointer"
                  style={{ background: 'var(--bg-subtle)' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="field-group">
              <span className="field-label">{t('travelers')}</span>
              <div
                className="h-[44px] rounded-[var(--radius-md)] border flex items-center justify-between px-2"
                style={{ borderColor: 'var(--border-strong)', background: 'var(--app-input-bg)' }}
              >
                <button
                  type="button"
                  aria-label="Decrease travelers"
                  onClick={() => setTravelers((p) => Math.max(1, p - 1))}
                  className="w-8 h-8 rounded-[var(--radius-sm)] flex items-center justify-center cursor-pointer"
                  style={{ background: 'var(--bg-subtle)' }}
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="text-sm font-bold tabular-nums-strict">{travelers}</span>
                <button
                  type="button"
                  aria-label="Increase travelers"
                  onClick={() => setTravelers((p) => Math.min(20, p + 1))}
                  className="w-8 h-8 rounded-[var(--radius-sm)] flex items-center justify-center cursor-pointer"
                  style={{ background: 'var(--bg-subtle)' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Visual Travel Style Selector (2x2 Balanced Cards) */}
          <div className="field-group">
            <span className="field-label">{t('travelStyle')}</span>
            <div className="grid grid-cols-2 gap-2">
              {STYLE_OPTIONS.map((opt) => {
                const active = style === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setStyle(opt.value)}
                    className="p-3 rounded-[var(--radius-md)] border text-left flex flex-col justify-start cursor-pointer transition-colors focus-ring-visible"
                    style={{
                      background: active ? 'var(--brand-primary-soft)' : 'var(--bg-subtle)',
                      borderColor: active ? 'var(--brand-primary)' : 'var(--border-subtle)',
                    }}
                  >
                    <p
                      className="text-xs font-bold leading-snug"
                      style={{ color: active ? 'var(--brand-primary)' : 'var(--text-primary)' }}
                    >
                      {lang === 'id' ? opt.labelId : opt.labelEn}
                    </p>
                    <p
                      className="text-[11px] mt-0.5 leading-snug"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {lang === 'id' ? opt.descId : opt.descEn}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        plan && (
          <div className="space-y-3.5 pt-1">
            {/* Step 2 Navigation Bar */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setStep('configure')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer hover:opacity-80"
                style={{ color: 'var(--text-secondary)' }}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{lang === 'id' ? 'Ubah Pengaturan' : 'Edit Settings'}</span>
              </button>
              <AppButton
                size="sm"
                variant="secondary"
                leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                onClick={() => runGenerate(variationSeed + 1)}
              >
                {t('regenerateBtn')}
              </AppButton>
            </div>

            <GeneratedPlanPreview
              plan={plan}
              tripName={draftTripName}
              onTripNameChange={setDraftTripName}
              startDate={startDate}
              isStale={false}
              includePacking={includePacking}
              onIncludePackingChange={setIncludePacking}
              applying={applying}
              embedded
              onRefreshDraft={() => runGenerate(0)}
              onRegenerate={() => runGenerate(variationSeed + 1)}
              onRemoveActivity={handleRemoveDraftActivity}
              onApply={handleApplyTrip}
            />
          </div>
        )
      )}
    </BottomSheet>
  );
};
