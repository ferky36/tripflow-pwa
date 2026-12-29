import React, { useMemo, useState } from 'react';
import { AnimatePresence, m } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Compass,
  MapPin,
  Minus,
  Plus,
  Wallet,
  WifiOff,
} from 'lucide-react';
import { db } from '../db/database';
import { useApp } from '../context/AppContext';
import {
  generateOfflineItinerary,
  POPULAR_DESTINATIONS,
  type TravelStyle,
} from '../utils/offlineGenerator';
import { MOTION_EASE } from '../motion/presets';
import { SAFE_AREA_BOTTOM, SAFE_AREA_TOP, triggerHapticLight } from '../platform/safeArea';
import { AppButton, FormField } from './ui';
import { WelcomeMotionGraphic } from './WelcomeMotionGraphic';
import { PlanProcessingView } from './generator/PlanProcessingView';

const STYLE_CHOICES: Array<{
  value: TravelStyle;
  labelId: string;
  descId: string;
  labelEn: string;
  descEn: string;
}> = [
  {
    value: 'Eksplorasi & Kuliner',
    labelId: 'Eksplorasi & Kuliner',
    descId: 'Ikonik & rasa lokal',
    labelEn: 'Explore & Culinary',
    descEn: 'Icons & local food',
  },
  {
    value: 'Santai & Healing',
    labelId: 'Santai & Healing',
    descId: 'Ritme santai 2 spot/hari',
    labelEn: 'Relax & Healing',
    descEn: 'Slow pace 2 stops/day',
  },
  {
    value: 'Hemat / Backpacker',
    labelId: 'Hemat / Backpacker',
    descId: 'Ramah kantong',
    labelEn: 'Budget / Backpacker',
    descEn: 'Cost-friendly picks',
  },
  {
    value: 'Keluarga & Anak',
    labelId: 'Keluarga & Anak',
    descId: 'Jam ramah anak',
    labelEn: 'Family & Kids',
    descEn: 'Kid-friendly hours',
  },
];

function getTimeGreeting(lang: 'id' | 'en'): string {
  const hour = new Date().getHours();
  if (lang === 'en') {
    if (hour < 12) return 'Good morning, traveler!';
    if (hour < 17) return 'Good afternoon, traveler!';
    return 'Good evening, traveler!';
  }
  if (hour < 11) return 'Selamat pagi, traveler!';
  if (hour < 15) return 'Selamat siang, traveler!';
  if (hour < 18) return 'Selamat sore, traveler!';
  return 'Selamat malam, traveler!';
}

function scrollChipToCenter(el: HTMLElement | null) {
  el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
}

interface WelcomeOnboardingProps {
  onComplete: (tripId?: number) => void;
  onExploreSample: () => void | Promise<void>;
  onStartEmpty: () => void;
}

export const WelcomeOnboarding: React.FC<WelcomeOnboardingProps> = ({
  onComplete,
  onExploreSample,
  onStartEmpty,
}) => {
  const { t, lang, setLang, showToast } = useApp();
  const [step, setStep] = useState<1 | 2 | 'processing'>(1);
  const [destination, setDestination] = useState('');
  const [days, setDays] = useState(3);
  const [travelers, setTravelers] = useState(2);
  const [style, setStyle] = useState<TravelStyle>('Eksplorasi & Kuliner');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [submitting, setSubmitting] = useState<'auto' | 'blank' | null>(null);

  const greeting = useMemo(() => getTimeGreeting(lang), [lang]);
  const typedDest = destination.trim();
  const destClean = typedDest || (lang === 'id' ? 'Liburan Baru' : 'New Trip');

  const handleAutoPlan = async () => {
    setSubmitting('auto');
    setStep('processing');
    triggerHapticLight();
    try {
      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      await new Promise((resolve) => window.setTimeout(resolve, reducedMotion ? 220 : 1250));

      const plan = generateOfflineItinerary(destClean, days, travelers, style);
      const tripId = await db.trips.add({
        name: plan.tripName,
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
      await db.packingItems.bulkAdd(
        plan.packingItems.map((p) => ({ tripId, text: p.text, category: p.category, done: false }))
      );

      triggerHapticLight();
      showToast(
        lang === 'id' ? `Rencana "${plan.tripName}" siap!` : `"${plan.tripName}" is ready!`,
        'success'
      );
      onComplete(tripId);
    } finally {
      setSubmitting(null);
    }
  };

  const handleStartBlank = async () => {
    setSubmitting('blank');
    try {
      const tripName = `${destClean} ${days}${lang === 'id' ? 'H' : 'D'}`;
      const tripId = await db.trips.add({
        name: tripName,
        destination: destClean,
        startDate,
        daysCount: days,
        budgetTarget: days * travelers * 850000,
        createdAt: Date.now(),
      });
      await db.members.add({
        tripId,
        name: lang === 'id' ? 'Saya' : 'Me',
        color: '#0D9488',
      });
      triggerHapticLight();
      showToast(
        lang === 'id' ? `Trip "${tripName}" dibuat!` : `Trip "${tripName}" created!`,
        'success'
      );
      onComplete(tripId);
    } finally {
      setSubmitting(null);
    }
  };

  return (
    <div
      className="min-h-[100dvh] w-full flex justify-center"
      style={{ background: 'var(--bg-outer)' }}
    >
      <div
        className="w-full max-w-[480px] min-h-[100dvh] flex flex-col px-5"
        style={{
          background: 'var(--bg-canvas)',
          color: 'var(--text-primary)',
          paddingTop: `calc(var(--space-4) + ${SAFE_AREA_TOP})`,
          paddingBottom: `calc(var(--space-6) + ${SAFE_AREA_BOTTOM})`,
        }}
      >
        {/* Top Minimal Brand + Language + Progress Bar */}
        <div className="flex items-center justify-between gap-2 pb-4">
          <div className="flex items-center gap-2">
            <div
              className="w-8 h-8 rounded-[var(--radius-md)] flex items-center justify-center"
              style={{ background: 'var(--brand-primary-soft)', color: 'var(--brand-primary)' }}
            >
              <MapPin className="w-4 h-4" />
            </div>
            <span className="text-sm font-bold tracking-tight">TripFlow</span>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1" aria-label={`Step ${step} of 2`}>
              <span
                className="h-1.5 rounded-full transition-all duration-200"
                style={{
                  width: step === 1 ? '18px' : '6px',
                  background: step === 1 ? 'var(--brand-primary)' : 'var(--border-strong)',
                }}
              />
              <span
                className="h-1.5 rounded-full transition-all duration-200"
                style={{
                  width: step === 2 ? '18px' : '6px',
                  background: step === 2 ? 'var(--brand-primary)' : 'var(--border-strong)',
                }}
              />
            </div>

            <button
              type="button"
              onClick={() => setLang(lang === 'id' ? 'en' : 'id')}
              className="px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer"
              style={{
                background: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              {lang === 'id' ? 'ID' : 'EN'}
            </button>
          </div>
        </div>

        {/* Conversational 2-Step Body */}
        <div className="flex-1 flex flex-col justify-center">
          <AnimatePresence mode="wait">
            {step === 'processing' ? (
              <PlanProcessingView
                key="welcome-processing"
                destination={destClean}
                days={days}
                style={style}
              />
            ) : step === 1 ? (
              <m.div
                key="welcome-step-1"
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.22, ease: MOTION_EASE.standard }}
                className="space-y-5"
              >
                <WelcomeMotionGraphic destinationLabel={typedDest || undefined} />

                {/* Warm Greeting */}
                <div className="space-y-1.5">
                  <p className="text-xs font-bold" style={{ color: 'var(--brand-primary)' }}>
                    {greeting}
                  </p>
                  <h1 className="text-[24px] leading-[30px] font-bold tracking-tight">
                    {t('welcomeQuestion')}
                  </h1>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {t('welcomeSubtitle')}
                  </p>
                </div>

                {/* Compact Value Highlights */}
                <div className="grid grid-cols-3 gap-2">
                  {[
                    {
                      icon: <Calendar className="w-3.5 h-3.5" />,
                      label: lang === 'id' ? 'Jadwal & Peta' : 'Plan & Map',
                    },
                    {
                      icon: <Wallet className="w-3.5 h-3.5" />,
                      label: lang === 'id' ? 'Split Bill' : 'Split Bill',
                    },
                    {
                      icon: <WifiOff className="w-3.5 h-3.5" />,
                      label: lang === 'id' ? 'Siap Offline' : 'Offline Ready',
                    },
                  ].map((pill) => (
                    <div
                      key={pill.label}
                      className="rounded-[var(--radius-md)] px-2.5 py-2 border flex items-center justify-center gap-1.5 text-[11px] font-semibold"
                      style={{
                        background: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <span style={{ color: 'var(--brand-primary)' }}>{pill.icon}</span>
                      <span className="truncate">{pill.label}</span>
                    </div>
                  ))}
                </div>

                {/* Destination Picker Card */}
                <div
                  className="p-4 rounded-[var(--radius-xl)] border space-y-3"
                  style={{
                    background: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    boxShadow: 'var(--shadow-sm)',
                  }}
                >
                  <FormField label={t('destination')}>
                    <input
                      type="text"
                      className="field-input"
                      value={destination}
                      onChange={(e) => setDestination(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') setStep(2);
                      }}
                      placeholder={t('welcomeDestPlaceholder')}
                    />
                  </FormField>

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
                            triggerHapticLight();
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

                {/* Step 1 Actions */}
                <div className="space-y-2">
                  <AppButton
                    fullWidth
                    size="lg"
                    rightIcon={<ArrowRight className="w-4 h-4" />}
                    onClick={() => {
                      triggerHapticLight();
                      setStep(2);
                    }}
                  >
                    {typedDest
                      ? lang === 'id'
                        ? `Lanjut ke ${typedDest}`
                        : `Continue to ${typedDest}`
                      : lang === 'id'
                        ? 'Lanjut'
                        : 'Continue'}
                  </AppButton>
                  <div className="flex items-center justify-center gap-4 pt-1">
                    <button
                      type="button"
                      onClick={onStartEmpty}
                      className="py-1.5 text-xs font-semibold cursor-pointer transition-opacity hover:opacity-80"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {lang === 'id' ? 'Mulai kosongan dulu' : 'Start empty'}
                    </button>
                    <span className="text-xs opacity-40" aria-hidden="true">•</span>
                    <button
                      type="button"
                      onClick={() => void onExploreSample()}
                      className="py-1.5 text-xs font-semibold cursor-pointer transition-opacity hover:opacity-80"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {t('welcomeTrySample')}
                    </button>
                  </div>
                </div>
              </m.div>
            ) : (
              <m.div
                key="welcome-step-2"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 16 }}
                transition={{ duration: 0.22, ease: MOTION_EASE.standard }}
                className="space-y-4"
              >
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer hover:opacity-80"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{lang === 'id' ? 'Ganti tujuan' : 'Change destination'}</span>
                </button>

                <div className="space-y-1">
                  <h2 className="text-[22px] leading-[28px] font-bold tracking-tight">
                    {lang === 'id' ? `Liburan ke ${destClean}` : `Trip to ${destClean}`}
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {lang === 'id'
                      ? 'Atur durasi & gaya liburanmu, kami siapkan jadwal lengkapnya.'
                      : 'Pick your pace and dates — we will build your itinerary.'}
                  </p>
                </div>

                {/* Details Card */}
                <div
                  className="p-4 rounded-[var(--radius-xl)] border space-y-3.5"
                  style={{
                    background: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    boxShadow: 'var(--shadow-sm)',
                  }}
                >
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="field-group">
                      <span className="field-label">{t('durationDays')}</span>
                      <div
                        className="h-[44px] rounded-[var(--radius-md)] border flex items-center justify-between px-2"
                        style={{
                          borderColor: 'var(--border-strong)',
                          background: 'var(--app-input-bg)',
                        }}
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
                        style={{
                          borderColor: 'var(--border-strong)',
                          background: 'var(--app-input-bg)',
                        }}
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

                  <FormField label={t('startDate')}>
                    <input
                      type="date"
                      className="field-input"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                    />
                  </FormField>

                  <div className="field-group">
                    <span className="field-label">{t('travelStyle')}</span>
                    <div className="grid grid-cols-2 gap-2">
                      {STYLE_CHOICES.map((opt) => {
                        const active = style === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => {
                              setStyle(opt.value);
                              triggerHapticLight();
                            }}
                            className="p-2.5 rounded-[var(--radius-md)] border text-left flex flex-col justify-start cursor-pointer transition-colors"
                            style={{
                              background: active
                                ? 'var(--brand-primary-soft)'
                                : 'var(--bg-subtle)',
                              borderColor: active
                                ? 'var(--brand-primary)'
                                : 'var(--border-subtle)',
                            }}
                          >
                            <p
                              className="text-xs font-bold leading-snug"
                              style={{
                                color: active ? 'var(--brand-primary)' : 'var(--text-primary)',
                              }}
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

                {/* Step 2 Actions */}
                <div className="space-y-2">
                  <AppButton
                    fullWidth
                    size="lg"
                    loading={submitting === 'auto'}
                    disabled={submitting !== null}
                    leftIcon={<Compass className="w-4 h-4" />}
                    rightIcon={<ArrowRight className="w-4 h-4" />}
                    onClick={handleAutoPlan}
                  >
                    {t('welcomeAutoPlan')}
                  </AppButton>
                  <AppButton
                    fullWidth
                    variant="secondary"
                    loading={submitting === 'blank'}
                    disabled={submitting !== null}
                    onClick={handleStartBlank}
                  >
                    {t('welcomeStartEmpty')}
                  </AppButton>
                </div>
              </m.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};
