import React, { useState } from 'react';
import { Sparkles, CheckCircle2 } from 'lucide-react';
import { db } from '../db/database';
import { useApp } from '../context/AppContext';
import type { TabId } from '../types/models';
import {
  generateOfflineItinerary,
  POPULAR_DESTINATIONS,
  type GeneratedPlan,
  type TravelStyle,
} from '../utils/offlineGenerator';

const STYLES: TravelStyle[] = [
  'Eksplorasi & Kuliner',
  'Santai & Healing',
  'Hemat / Backpacker',
  'Keluarga & Anak',
];

interface GeneratorPageProps {
  onApplied: (tab: TabId) => void;
}

export const GeneratorPage: React.FC<GeneratorPageProps> = ({ onApplied }) => {
  const { t, setActiveTripId, formatMoney, showToast, lang } = useApp();
  const [destination, setDestination] = useState('Tokyo');
  const [days, setDays] = useState(3);
  const [travelers, setTravelers] = useState(2);
  const [style, setStyle] = useState<TravelStyle>('Eksplorasi & Kuliner');
  const [plan, setPlan] = useState<GeneratedPlan | null>(null);

  const handleGenerate = () => {
    const result = generateOfflineItinerary(destination, days, travelers, style);
    setPlan(result);
    showToast(lang === 'id' ? 'Draf itinerary dibuat offline!' : 'Offline draft generated!');
  };

  const handleApplyTrip = async () => {
    if (!plan) return;
    const today = new Date().toISOString().slice(0, 10);
    const tripId = await db.trips.add({
      name: plan.tripName,
      destination: plan.destination,
      startDate: today,
      daysCount: plan.daysCount,
      budgetTarget: plan.budgetTarget,
      createdAt: Date.now(),
    });

    const colors = ['#0D9488', '#EA580C', '#0284C7', '#059669', '#D97706'];
    const memberRows = Array.from({ length: plan.travelers }, (_, i) => ({
      tripId,
      name: i === 0 ? (lang === 'id' ? 'Saya' : 'Me') : `${lang === 'id' ? 'Teman' : 'Friend'} ${i}`,
      color: colors[i % colors.length],
    }));
    await db.members.bulkAdd(memberRows);

    await db.activities.bulkAdd(
      plan.activities.map((a) => ({
        ...a,
        tripId,
      }))
    );

    await db.packingItems.bulkAdd(
      plan.packingItems.map((p) => ({
        tripId,
        text: p.text,
        category: p.category,
        done: false,
      }))
    );

    setActiveTripId(tripId);
    showToast(lang === 'id' ? `Trip "${plan.tripName}" siap dipakai!` : `Trip "${plan.tripName}" ready!`);
    onApplied('timeline');
  };

  return (
    <div className="screen-animate px-4 pt-3.5 space-y-4">
      <div
        className="rounded-2xl p-4 border space-y-4"
        style={{
          background: 'var(--app-surface)',
          borderColor: 'var(--app-border)',
          boxShadow: 'var(--app-shadow)',
        }}
      >
        <div>
          <span
            className="inline-block px-2.5 py-0.5 rounded-md text-[11px] font-bold mb-1.5"
            style={{ background: 'var(--app-primary-soft)', color: 'var(--app-primary)' }}
          >
            {t('genBadge')}
          </span>
          <h3 className="text-base font-bold">{t('genTitle')}</h3>
          <p className="text-xs mt-0.5" style={{ color: 'var(--app-text-3)' }}>
            {t('genDesc')}
          </p>
        </div>

        {/* Popular Destinations */}
        <div className="field-group">
          <label className="field-label">{t('popularDest')}</label>
          <div className="flex flex-wrap gap-2">
            {POPULAR_DESTINATIONS.map((dest) => {
              const active = destination.toLowerCase() === dest.toLowerCase();
              return (
                <button
                  key={dest}
                  type="button"
                  onClick={() => setDestination(dest)}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition"
                  style={{
                    background: active ? 'var(--app-primary)' : 'var(--app-surface-2)',
                    color: active ? '#FFFFFF' : 'var(--app-text-2)',
                  }}
                >
                  {dest}
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Destination */}
        <div className="field-group">
          <label htmlFor="gen-dest" className="field-label">{t('customDest')}</label>
          <input
            id="gen-dest"
            type="text"
            className="field-input"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            placeholder="Lombok, Kyoto, Labuan Bajo..."
          />
        </div>

        {/* Duration & Travelers */}
        <div className="grid grid-cols-2 gap-3">
          <div className="field-group">
            <label className="field-label">{t('durationDays')}</label>
            <div
              className="h-[44px] rounded-xl border flex items-center justify-between px-2.5"
              style={{ borderColor: 'var(--app-input-border)', background: 'var(--app-input-bg)' }}
            >
              <button
                type="button"
                onClick={() => setDays((d) => Math.max(1, d - 1))}
                className="w-8 h-8 rounded-lg font-bold flex items-center justify-center cursor-pointer"
                style={{ background: 'var(--app-surface-2)' }}
              >
                −
              </button>
              <span className="text-sm font-bold tabular-nums">{days}</span>
              <button
                type="button"
                onClick={() => setDays((d) => Math.min(14, d + 1))}
                className="w-8 h-8 rounded-lg font-bold flex items-center justify-center cursor-pointer"
                style={{ background: 'var(--app-surface-2)' }}
              >
                +
              </button>
            </div>
          </div>

          <div className="field-group">
            <label className="field-label">{t('travelers')}</label>
            <div
              className="h-[44px] rounded-xl border flex items-center justify-between px-2.5"
              style={{ borderColor: 'var(--app-input-border)', background: 'var(--app-input-bg)' }}
            >
              <button
                type="button"
                onClick={() => setTravelers((p) => Math.max(1, p - 1))}
                className="w-8 h-8 rounded-lg font-bold flex items-center justify-center cursor-pointer"
                style={{ background: 'var(--app-surface-2)' }}
              >
                −
              </button>
              <span className="text-sm font-bold tabular-nums">{travelers}</span>
              <button
                type="button"
                onClick={() => setTravelers((p) => Math.min(20, p + 1))}
                className="w-8 h-8 rounded-lg font-bold flex items-center justify-center cursor-pointer"
                style={{ background: 'var(--app-surface-2)' }}
              >
                +
              </button>
            </div>
          </div>
        </div>

        {/* Travel Style */}
        <div className="field-group">
          <label htmlFor="gen-style" className="field-label">{t('travelStyle')}</label>
          <div className="select-wrap">
            <select
              id="gen-style"
              className="field-select"
              value={style}
              onChange={(e) => setStyle(e.target.value as TravelStyle)}
            >
              {STYLES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          className="w-full h-[46px] rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 shadow-sm cursor-pointer"
          style={{ background: 'var(--app-primary)' }}
        >
          <Sparkles className="w-4 h-4" />
          <span>{t('generateBtn')}</span>
        </button>
      </div>

      {/* Preview Generated Plan */}
      {plan && (
        <div
          className="rounded-2xl p-4 border space-y-3"
          style={{ background: 'var(--app-surface)', borderColor: 'var(--app-border)' }}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-bold" style={{ color: 'var(--app-primary)' }}>
                {lang === 'id' ? 'Draf Siap Digunakan' : 'Draft Ready'}
              </p>
              <h4 className="text-sm font-bold mt-0.5">
                {plan.destination} • {plan.daysCount} {t('days')} ({plan.travelers} {t('people')})
              </h4>
              <p className="text-xs mt-0.5" style={{ color: 'var(--app-text-3)' }}>
                Est. Budget: {formatMoney(plan.budgetTarget)} • {plan.activities.length}{' '}
                {lang === 'id' ? 'aktivitas' : 'activities'}
              </p>
            </div>
          </div>

          <div className="space-y-2 max-h-[240px] overflow-y-auto no-scrollbar">
            {Array.from({ length: plan.daysCount }, (_, i) => i + 1).map((d) => {
              const dayItems = plan.activities.filter((a) => a.dayNumber === d);
              return (
                <div
                  key={d}
                  className="p-3 rounded-xl text-xs space-y-1"
                  style={{ background: 'var(--app-surface-2)' }}
                >
                  <p className="font-bold" style={{ color: 'var(--app-text)' }}>
                    {t('dayLabel')} {d}
                  </p>
                  {dayItems.map((item, idx) => (
                    <p key={idx} style={{ color: 'var(--app-text-2)' }}>
                      • <span className="font-semibold tabular-nums">{item.time}</span> {item.title}
                    </p>
                  ))}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleApplyTrip}
            className="w-full h-[46px] rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 cursor-pointer"
            style={{ background: 'var(--app-primary)' }}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{t('applyTripBtn')}</span>
          </button>
        </div>
      )}
    </div>
  );
};
