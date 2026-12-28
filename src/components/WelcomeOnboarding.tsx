import React, { useState } from 'react';
import { m } from 'motion/react';
import { ArrowRight, Compass, Minus, Plus } from 'lucide-react';
import { db } from '../db/database';
import { useApp } from '../context/AppContext';
import { generateOfflineItinerary, POPULAR_DESTINATIONS } from '../utils/offlineGenerator';
import { MOTION_EASE } from '../motion/presets';
import { SAFE_AREA_BOTTOM, SAFE_AREA_TOP } from '../platform/safeArea';
import { AppButton, FormField } from './ui';
import { WelcomeMotionGraphic } from './WelcomeMotionGraphic';

interface WelcomeOnboardingProps {
  onComplete: (tripId?: number) => void;
  onExploreSample: () => void;
}

export const WelcomeOnboarding: React.FC<WelcomeOnboardingProps> = ({
  onComplete,
  onExploreSample,
}) => {
  const { t, lang, showToast } = useApp();
  const [destination, setDestination] = useState('');
  const [days, setDays] = useState(3);
  const [travelers, setTravelers] = useState(2);
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [submitting, setSubmitting] = useState<'auto' | 'blank' | null>(null);

  const destClean = destination.trim() || 'Bali';

  const handleAutoPlan = async () => {
    setSubmitting('auto');
    try {
      const plan = generateOfflineItinerary(destClean, days, travelers, 'Eksplorasi & Kuliner');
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
          name: i === 0 ? (lang === 'id' ? 'Saya' : 'Me') : `${lang === 'id' ? 'Teman' : 'Friend'} ${i}`,
          color: colors[i % colors.length],
        }))
      );
      await db.activities.bulkAdd(plan.activities.map((a) => ({ ...a, tripId })));
      await db.packingItems.bulkAdd(
        plan.packingItems.map((p) => ({ tripId, text: p.text, category: p.category, done: false }))
      );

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
      <m.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: MOTION_EASE.standard }}
        className="w-full max-w-[480px] min-h-[100dvh] flex flex-col px-5"
        style={{
          background: 'var(--bg-canvas)',
          color: 'var(--text-primary)',
          paddingTop: `calc(var(--space-6) + ${SAFE_AREA_TOP})`,
          paddingBottom: `calc(var(--space-6) + ${SAFE_AREA_BOTTOM})`,
        }}
      >
        <div className="flex-1 flex flex-col justify-center space-y-5">
          {/* Motion Graphic Header */}
          <WelcomeMotionGraphic />

          {/* Greeting & Question */}
          <div className="space-y-1.5">
            <p className="text-xs font-semibold" style={{ color: 'var(--brand-primary)' }}>
              {t('welcomeGreeting')}
            </p>
            <h1 className="text-[22px] leading-[28px] font-bold tracking-tight">
              {t('welcomeQuestion')}
            </h1>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {t('welcomeSubtitle')}
            </p>
          </div>

          {/* Quick Input Card */}
          <div
            className="p-4 rounded-[var(--radius-lg)] border space-y-3.5"
            style={{
              background: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <FormField label={t('destination')}>
              <input
                type="text"
                className="field-input"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder={t('welcomeDestPlaceholder')}
              />
            </FormField>

            {/* Quick destination chips */}
            <div className="flex flex-wrap gap-1.5">
              {POPULAR_DESTINATIONS.map((dest) => {
                const active = destination.trim().toLowerCase() === dest.toLowerCase();
                return (
                  <button
                    key={dest}
                    type="button"
                    onClick={() => setDestination(dest)}
                    className="px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-semibold cursor-pointer transition-colors focus-ring-visible"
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

            {/* Duration, Travelers & Start Date */}
            <div className="grid grid-cols-2 gap-2.5">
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

            <FormField label={t('startDate')}>
              <input
                type="date"
                className="field-input"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </FormField>
          </div>

          {/* Primary & Secondary Actions */}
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
            <button
              type="button"
              onClick={onExploreSample}
              className="w-full py-2 text-xs font-semibold cursor-pointer transition-opacity hover:opacity-80"
              style={{ color: 'var(--text-muted)' }}
            >
              {t('welcomeTrySample')}
            </button>
          </div>
        </div>
      </m.div>
    </div>
  );
};
