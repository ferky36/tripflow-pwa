import React, { useState } from 'react';
import {
  ArrowLeft,
  Car,
  Check,
  CheckCircle2,
  Coffee,
  Compass,
  Home,
  MapPin,
  Minus,
  Plane,
  Plus,
  RefreshCw,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { db } from '../../db/database';
import { useApp } from '../../context/AppContext';
import { triggerHapticLight } from '../../platform/safeArea';
import {
  computeBudgetBreakdown,
  estimateBudgetTarget,
  POPULAR_DESTINATIONS,
  type GeneratedPlan,
  type TravelStyle,
} from '../../utils/offlineGenerator';
import {
  generateSmartItinerary,
  type PlanSource,
} from '../../utils/onlinePlanGenerator';
import {
  loadLastOrigin,
  persistLastOrigin,
  type TravelTransportMode,
} from '../../utils/originTravelEstimator';
import { BottomSheet } from '../BottomSheet';
import { AppButton } from '../ui';
import { GeneratedPlanPreview } from './GeneratedPlanPreview';
import { PlanProcessingView } from './PlanProcessingView';

const STYLE_OPTIONS: Array<{
  value: TravelStyle;
  icon: React.FC<{ className?: string; 'aria-hidden'?: boolean }>;
  labelId: string;
  descId: string;
  labelEn: string;
  descEn: string;
}> = [
  {
    value: 'Eksplorasi & Kuliner',
    icon: Compass,
    labelId: 'Eksplorasi & Kuliner',
    descId: '3 spot/hari • Ikonik & lokal',
    labelEn: 'Explore & Culinary',
    descEn: '3 stops/day • Local icons',
  },
  {
    value: 'Santai & Healing',
    icon: Coffee,
    labelId: 'Santai & Healing',
    descId: '2 spot/hari • Mulai 10:00',
    labelEn: 'Relax & Healing',
    descEn: '2 stops/day • Slow pace',
  },
  {
    value: 'Hemat / Backpacker',
    icon: Wallet,
    labelId: 'Hemat / Backpacker',
    descId: '3 spot/hari • Ramah budget',
    labelEn: 'Budget / Backpacker',
    descEn: '3 stops/day • Cost-friendly',
  },
  {
    value: 'Keluarga & Anak',
    icon: Users,
    labelId: 'Keluarga & Anak',
    descId: '3 spot/hari • Ramah anak',
    labelEn: 'Family & Kids',
    descEn: '3 stops/day • Kid-friendly',
  },
];

function formatDateRangePreview(startDateStr: string, days: number, lang: 'id' | 'en'): string {
  const start = new Date(`${startDateStr}T00:00:00`);
  if (Number.isNaN(start.getTime())) return '';
  const end = new Date(start);
  end.setDate(start.getDate() + Math.max(0, days - 1));
  const locale = lang === 'id' ? 'id-ID' : 'en-US';
  const fmt = (d: Date) => d.toLocaleDateString(locale, { day: 'numeric', month: 'short' });
  return days <= 1 ? fmt(start) : `${fmt(start)} – ${fmt(end)}`;
}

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
  const [origin, setOrigin] = useState(() => loadLastOrigin());
  const [transportMode, setTransportMode] = useState<TravelTransportMode>('car');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [days, setDays] = useState(3);
  const [travelers, setTravelers] = useState(2);
  const [style, setStyle] = useState<TravelStyle>('Eksplorasi & Kuliner');

  const [variationSeed, setVariationSeed] = useState(0);
  const [plan, setPlan] = useState<GeneratedPlan | null>(null);
  const [planSource, setPlanSource] = useState<PlanSource>('offline');
  const [regenerating, setRegenerating] = useState(false);
  const [draftTripName, setDraftTripName] = useState('');
  const [includePacking, setIncludePacking] = useState(true);
  const [applying, setApplying] = useState(false);

  const runGenerate = async (nextSeed: number, withProcessing = false) => {
    setVariationSeed(nextSeed);
    persistLastOrigin(origin);
    triggerHapticLight();

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const minDelayMs = withProcessing ? (reducedMotion ? 200 : 700) : 0;
    const startedAt = Date.now();

    if (withProcessing) {
      setStep('processing');
    } else {
      setRegenerating(true);
    }

    try {
      const { plan: result, source } = await generateSmartItinerary({
        destination,
        origin,
        transportMode,
        days,
        travelers,
        style,
        lang,
        variationSeed: nextSeed,
      });

      const elapsed = Date.now() - startedAt;
      if (minDelayMs > elapsed) {
        await new Promise((resolve) => window.setTimeout(resolve, minDelayMs - elapsed));
      }

      setPlan(result);
      setPlanSource(source);
      setDraftTripName(result.tripName);
      setStep('preview');
      triggerHapticLight();
    } finally {
      setRegenerating(false);
    }
  };

  const handleRemoveDraftActivity = (dayNumber: number, itemTitle: string, itemTime: string) => {
    setPlan((prev) => {
      if (!prev) return null;
      const nextActivities = prev.activities.filter(
        (a) => !(a.dayNumber === dayNumber && a.title === itemTitle && a.time === itemTime)
      );
      const originTravelCost = prev.originTravel?.totalCost ?? 0;
      return {
        ...prev,
        activities: nextActivities,
        budgetBreakdown: computeBudgetBreakdown(
          nextActivities,
          prev.daysCount,
          prev.travelers,
          prev.style,
          originTravelCost
        ),
        budgetTarget: estimateBudgetTarget(
          nextActivities,
          prev.daysCount,
          prev.style,
          prev.travelers,
          originTravelCost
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

  const cleanDest = destination.trim();
  const dateRangePreview = formatDateRangePreview(startDate, days, lang);
  const dynamicCtaLabel = cleanDest
    ? lang === 'id'
      ? `Buat Rencana ${days} Hari ke ${cleanDest}`
      : `Plan ${days}-Day ${cleanDest} Trip`
    : t('generateBtn');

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
        onClick={() => void runGenerate(0, true)}
      >
        {dynamicCtaLabel}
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
          {/* Unified Destination Block (Input + Quick Popular Chips) */}
          <div className="space-y-2.5">
            <label htmlFor="autoplan-dest" className="field-label">
              {lang === 'id' ? 'Ke mana tujuanmu?' : 'Where are you heading?'}
            </label>
            <div className="relative">
              <MapPin
                className="w-4 h-4 pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--brand-primary)' }}
                aria-hidden="true"
              />
              <input
                id="autoplan-dest"
                type="text"
                className={`field-input !pl-10 ${destination ? '!pr-9' : ''}`}
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder={t('welcomeDestPlaceholder')}
              />
              {destination && (
                <button
                  type="button"
                  onClick={() => setDestination('')}
                  aria-label={lang === 'id' ? 'Hapus tujuan' : 'Clear destination'}
                  className="w-7 h-7 rounded-full flex items-center justify-center absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer hover:opacity-80 focus-ring-visible"
                  style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
              {POPULAR_DESTINATIONS.map((dest) => {
                const active = cleanDest.toLowerCase() === dest.toLowerCase();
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

          {/* Origin / Departure City (Optional — for Toll & Fuel / Ticket estimate) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="autoplan-origin" className="field-label">
                {lang === 'id' ? 'Berangkat dari mana?' : 'Departing from?'}
              </label>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {lang === 'id' ? 'Opsional • Est. tol & bensin' : 'Optional • Toll & fuel est.'}
              </span>
            </div>
            <div className="relative">
              <Home
                className="w-4 h-4 pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--text-muted)' }}
                aria-hidden="true"
              />
              <input
                id="autoplan-origin"
                type="text"
                className={`field-input !pl-10 ${origin ? '!pr-9' : ''}`}
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                placeholder={
                  lang === 'id'
                    ? 'Misal: Jakarta, Bekasi, Surabaya'
                    : 'e.g. Jakarta, Surabaya, Singapore'
                }
              />
              {origin && (
                <button
                  type="button"
                  onClick={() => setOrigin('')}
                  aria-label={lang === 'id' ? 'Hapus kota asal' : 'Clear origin city'}
                  className="w-7 h-7 rounded-full flex items-center justify-center absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer hover:opacity-80 focus-ring-visible"
                  style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div
              className={`grid transition-[grid-template-rows,opacity] duration-250 ease-out ${
                origin.trim().length >= 2
                  ? 'grid-rows-[1fr] opacity-100'
                  : 'grid-rows-[0fr] opacity-0 pointer-events-none'
              }`}
            >
              <div className="overflow-hidden min-h-0">
                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setTransportMode('car')}
                    className="h-10 px-3 rounded-[var(--radius-md)] border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors focus-ring-visible"
                    style={{
                      background:
                        transportMode === 'car' ? 'var(--brand-primary-soft)' : 'var(--bg-subtle)',
                      borderColor:
                        transportMode === 'car' ? 'var(--brand-primary)' : 'var(--border-subtle)',
                      color:
                        transportMode === 'car' ? 'var(--brand-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    <Car className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{lang === 'id' ? 'Mobil (Tol & Bensin)' : 'Car (Toll & Fuel)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTransportMode('public')}
                    className="h-10 px-3 rounded-[var(--radius-md)] border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors focus-ring-visible"
                    style={{
                      background:
                        transportMode === 'public'
                          ? 'var(--brand-primary-soft)'
                          : 'var(--bg-subtle)',
                      borderColor:
                        transportMode === 'public'
                          ? 'var(--brand-primary)'
                          : 'var(--border-subtle)',
                      color:
                        transportMode === 'public'
                          ? 'var(--brand-primary)'
                          : 'var(--text-secondary)',
                    }}
                  >
                    <Plane className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{lang === 'id' ? 'Pesawat / Kereta' : 'Flight / Train'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Grouped Trip Details Card (Start Date + Duration + Travelers) */}
          <div
            className="rounded-[var(--radius-lg)] p-3.5 border space-y-3"
            style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="autoplan-start" className="field-label">
                  {t('startDate')}
                </label>
                {dateRangePreview && (
                  <span
                    className="text-[11px] font-semibold tabular-nums-strict"
                    style={{ color: 'var(--brand-primary)' }}
                  >
                    {dateRangePreview}
                  </span>
                )}
              </div>
              <input
                id="autoplan-start"
                type="date"
                className="field-input"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="field-label">{t('durationDays')}</span>
                <div
                  className="h-[44px] rounded-[var(--radius-md)] border flex items-center justify-between px-2"
                  style={{ borderColor: 'var(--border-strong)', background: 'var(--app-input-bg)' }}
                >
                  <button
                    type="button"
                    aria-label="Decrease days"
                    onClick={() => setDays((d) => Math.max(1, d - 1))}
                    className="w-8 h-8 rounded-[var(--radius-sm)] flex items-center justify-center cursor-pointer active:scale-95 transition-transform focus-ring-visible"
                    style={{ background: 'var(--bg-subtle)' }}
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-sm font-bold tabular-nums-strict">{days}</span>
                  <button
                    type="button"
                    aria-label="Increase days"
                    onClick={() => setDays((d) => Math.min(14, d + 1))}
                    className="w-8 h-8 rounded-[var(--radius-sm)] flex items-center justify-center cursor-pointer active:scale-95 transition-transform focus-ring-visible"
                    style={{ background: 'var(--bg-subtle)' }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="field-label">{t('travelers')}</span>
                <div
                  className="h-[44px] rounded-[var(--radius-md)] border flex items-center justify-between px-2"
                  style={{ borderColor: 'var(--border-strong)', background: 'var(--app-input-bg)' }}
                >
                  <button
                    type="button"
                    aria-label="Decrease travelers"
                    onClick={() => setTravelers((p) => Math.max(1, p - 1))}
                    className="w-8 h-8 rounded-[var(--radius-sm)] flex items-center justify-center cursor-pointer active:scale-95 transition-transform focus-ring-visible"
                    style={{ background: 'var(--bg-subtle)' }}
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-sm font-bold tabular-nums-strict">{travelers}</span>
                  <button
                    type="button"
                    aria-label="Increase travelers"
                    onClick={() => setTravelers((p) => Math.min(20, p + 1))}
                    className="w-8 h-8 rounded-[var(--radius-sm)] flex items-center justify-center cursor-pointer active:scale-95 transition-transform focus-ring-visible"
                    style={{ background: 'var(--bg-subtle)' }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Visual Travel Style Selector (2x2 Cards with Subtle Icons & Active Check) */}
          <div className="space-y-2">
            <span className="field-label">{t('travelStyle')}</span>
            <div className="grid grid-cols-2 gap-2.5">
              {STYLE_OPTIONS.map((opt) => {
                const active = style === opt.value;
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setStyle(opt.value)}
                    aria-pressed={active}
                    className="relative p-3 rounded-[var(--radius-md)] border text-left flex flex-col gap-1.5 cursor-pointer transition-all active:scale-[0.98] focus-ring-visible"
                    style={{
                      background: active ? 'var(--brand-primary-soft)' : 'var(--bg-surface)',
                      borderColor: active ? 'var(--brand-primary)' : 'var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <Icon
                        className="w-4 h-4 shrink-0"
                        aria-hidden={true}
                      />
                      {active && (
                        <span
                          className="w-4 h-4 rounded-full flex items-center justify-center shrink-0"
                          style={{
                            background: 'var(--brand-primary)',
                            color: 'var(--brand-on-primary)',
                          }}
                        >
                          <Check className="w-2.5 h-2.5 stroke-[3]" aria-hidden="true" />
                        </span>
                      )}
                    </div>
                    <div>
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
                    </div>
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
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setStep('configure')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer hover:opacity-80 shrink-0"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{lang === 'id' ? 'Ubah' : 'Edit'}</span>
                </button>
                <span
                  className="px-2 py-0.5 rounded-full text-[10px] font-semibold truncate"
                  style={{
                    background:
                      planSource === 'offline' ? 'var(--bg-subtle)' : 'var(--brand-primary-soft)',
                    color:
                      planSource === 'offline' ? 'var(--text-secondary)' : 'var(--brand-primary)',
                  }}
                >
                  {planSource === 'gemini'
                    ? 'Gemini AI'
                    : planSource === 'groq'
                      ? 'Groq AI'
                      : lang === 'id'
                        ? 'Mode Offline'
                        : 'Offline Preset'}
                </span>
              </div>
              <AppButton
                size="sm"
                variant="secondary"
                loading={regenerating}
                leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                onClick={() => void runGenerate(variationSeed + 1)}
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
              onRefreshDraft={() => void runGenerate(0)}
              onRegenerate={() => void runGenerate(variationSeed + 1)}
              onRemoveActivity={handleRemoveDraftActivity}
              onApply={handleApplyTrip}
            />
          </div>
        )
      )}
    </BottomSheet>
  );
};
