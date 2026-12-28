import React, { useRef, useState } from 'react';
import { Compass, Minus, Plus } from 'lucide-react';
import { db } from '../db/database';
import { useApp } from '../context/AppContext';
import type { TabId } from '../types/models';
import { triggerHapticLight } from '../platform/safeArea';
import {
  computeBudgetBreakdown,
  estimateBudgetTarget,
  generateOfflineItinerary,
  POPULAR_DESTINATIONS,
  type GeneratedPlan,
  type TravelStyle,
} from '../utils/offlineGenerator';
import { AppButton, AppCard, FormField } from '../components/ui';
import { GeneratedPlanPreview } from '../components/generator/GeneratedPlanPreview';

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
    descId: '3 spot/hari • Ikonik & rasa lokal',
    labelEn: 'Explore & Culinary',
    descEn: '3 stops/day • Iconic & local food',
  },
  {
    value: 'Santai & Healing',
    labelId: 'Santai & Healing',
    descId: '2 spot/hari • Mulai 10:00 santai',
    labelEn: 'Relax & Healing',
    descEn: '2 stops/day • Unhurried pace',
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
    descId: '3 spot/hari • Jam ramah anak',
    labelEn: 'Family & Kids',
    descEn: '3 stops/day • Kid-friendly hours',
  },
];

function scrollChipToCenter(el: HTMLElement | null) {
  el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
}

interface GeneratorPageProps {
  onApplied: (tab: TabId) => void;
}

export const GeneratorPage: React.FC<GeneratorPageProps> = ({ onApplied }) => {
  const { t, setActiveTripId, showToast, lang } = useApp();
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

  const previewRef = useRef<HTMLDivElement | null>(null);

  const runGenerate = (nextSeed: number, shouldScroll = true) => {
    const result = generateOfflineItinerary(destination, days, travelers, style, nextSeed);
    setVariationSeed(nextSeed);
    setPlan(result);
    setDraftTripName(result.tripName);
    triggerHapticLight();
    showToast(
      lang === 'id' ? 'Draf itinerary siap ditinjau!' : 'Itinerary draft ready!',
      'success'
    );
    if (shouldScroll) {
      window.setTimeout(() => {
        previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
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
      const memberRows = Array.from({ length: plan.travelers }, (_, i) => ({
        tripId,
        name:
          i === 0 ? (lang === 'id' ? 'Saya' : 'Me') : `${lang === 'id' ? 'Teman' : 'Friend'} ${i}`,
        color: colors[i % colors.length],
      }));
      await db.members.bulkAdd(memberRows);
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
      triggerHapticLight();
      showToast(
        lang === 'id' ? `Trip "${finalName}" siap dipakai!` : `Trip "${finalName}" ready!`,
        'success'
      );
      onApplied('timeline');
    } finally {
      setApplying(false);
    }
  };

  const isDraftStale = Boolean(
    plan &&
      (plan.destination.toLowerCase() !== (destination.trim() || 'Bali').toLowerCase() ||
        plan.daysCount !== days ||
        plan.travelers !== travelers ||
        plan.style !== style)
  );

  return (
    <div className="screen-animate px-4 pt-3.5 space-y-4">
      <AppCard variant="elevated" className="space-y-4">
        <div>
          <h3 className="text-base font-bold tracking-tight">{t('genTitle')}</h3>
          <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {t('genDesc')}
          </p>
        </div>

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

        {/* Visual Travel Style Selector (2x2 Cards) */}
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
                  className="p-3 rounded-[var(--radius-md)] border text-left cursor-pointer transition-colors focus-ring-visible"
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
                  <p className="text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--text-muted)' }}>
                    {lang === 'id' ? opt.descId : opt.descEn}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <AppButton
          fullWidth
          size="lg"
          leftIcon={<Compass className="w-4 h-4" />}
          onClick={() => runGenerate(0, true)}
        >
          {t('generateBtn')}
        </AppButton>
      </AppCard>

      {/* Interactive Draft Preview */}
      {plan && (
        <div ref={previewRef} className="scroll-mt-20">
          <GeneratedPlanPreview
            plan={plan}
            tripName={draftTripName}
            onTripNameChange={setDraftTripName}
            startDate={startDate}
            isStale={isDraftStale}
            includePacking={includePacking}
            onIncludePackingChange={setIncludePacking}
            applying={applying}
            onRefreshDraft={() => runGenerate(0, false)}
            onRegenerate={() => runGenerate(variationSeed + 1, false)}
            onRemoveActivity={handleRemoveDraftActivity}
            onApply={handleApplyTrip}
          />
        </div>
      )}
    </div>
  );
};
