import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, Trash2 } from 'lucide-react';
import { db, deleteTripCascade } from '../db/database';
import { useApp } from '../context/AppContext';
import { BottomSheet } from './BottomSheet';

interface TripSwitcherSheetProps {
  open: boolean;
  onClose: () => void;
}

export const TripSwitcherSheet: React.FC<TripSwitcherSheetProps> = ({ open, onClose }) => {
  const { activeTripId, setActiveTripId, t, showToast, lang } = useApp();
  const trips = useLiveQuery(() => db.trips.orderBy('createdAt').reverse().toArray(), []) ?? [];

  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [destination, setDestination] = useState('');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [daysCount, setDaysCount] = useState('3');
  const [budgetTarget, setBudgetTarget] = useState('5000000');

  const handleCreateTrip = async () => {
    const cleanName = name.trim();
    if (!cleanName) {
      showToast(lang === 'id' ? 'Isi nama trip dulu' : 'Please enter a trip name');
      return;
    }
    const id = await db.trips.add({
      name: cleanName,
      destination: destination.trim() || cleanName,
      startDate,
      daysCount: Math.max(1, Math.min(30, Number(daysCount) || 3)),
      budgetTarget: Math.max(0, Number(budgetTarget) || 0),
      createdAt: Date.now(),
    });
    await db.members.add({
      tripId: id,
      name: lang === 'id' ? 'Saya' : 'Me',
      color: '#0D9488',
    });
    setActiveTripId(id);
    setName('');
    setDestination('');
    setCreating(false);
    onClose();
    showToast(lang === 'id' ? 'Trip baru dibuat!' : 'New trip created!');
  };

  const handleDeleteTrip = async (id: number, tripName: string) => {
    if (trips.length <= 1) {
      showToast(lang === 'id' ? 'Minimal harus ada 1 trip tersisa' : 'At least 1 trip must remain');
      return;
    }
    await deleteTripCascade(id);
    if (activeTripId === id) {
      const next = trips.find((tr) => tr.id !== id);
      if (next?.id) setActiveTripId(next.id);
    }
    showToast(lang === 'id' ? `Trip "${tripName}" dihapus` : `Trip "${tripName}" deleted`);
  };

  return (
    <BottomSheet
      open={open}
      onClose={() => {
        setCreating(false);
        onClose();
      }}
      title={creating ? t('newTrip') : t('tripsTitle')}
      footer={
        creating ? (
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="flex-1 h-[44px] rounded-xl text-sm font-bold cursor-pointer"
              style={{ background: 'var(--app-surface-2)', color: 'var(--app-text-2)' }}
            >
              {lang === 'id' ? 'Batal' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={handleCreateTrip}
              className="flex-1 h-[44px] rounded-xl text-sm font-bold text-white cursor-pointer"
              style={{ background: 'var(--app-primary)' }}
            >
              {t('saveTrip')}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="w-full h-[46px] rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 cursor-pointer"
            style={{ background: 'var(--app-primary)' }}
          >
            <Plus className="w-4 h-4" />
            <span>{t('newTrip')}</span>
          </button>
        )
      }
    >
      {creating ? (
        <div className="space-y-3.5 pt-1">
          <div className="field-group">
            <label htmlFor="new-trip-name" className="field-label">{t('tripName')}</label>
            <input
              id="new-trip-name"
              type="text"
              className="field-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Tokyo Autumn 2026"
            />
          </div>
          <div className="field-group">
            <label htmlFor="new-trip-dest" className="field-label">{t('destination')}</label>
            <input
              id="new-trip-dest"
              type="text"
              className="field-input"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="Contoh: Tokyo, Jepang"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="field-group">
              <label htmlFor="new-trip-date" className="field-label">{t('startDate')}</label>
              <input
                id="new-trip-date"
                type="date"
                className="field-input"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="field-group">
              <label htmlFor="new-trip-days" className="field-label">{t('daysCount')}</label>
              <input
                id="new-trip-days"
                type="number"
                min={1}
                max={30}
                className="field-input"
                value={daysCount}
                onChange={(e) => setDaysCount(e.target.value)}
              />
            </div>
          </div>
          <div className="field-group">
            <label htmlFor="new-trip-budget" className="field-label">{t('budgetTarget')}</label>
            <input
              id="new-trip-budget"
              type="number"
              className="field-input"
              value={budgetTarget}
              onChange={(e) => setBudgetTarget(e.target.value)}
            />
          </div>
        </div>
      ) : (
        <div className="space-y-2.5 pt-1">
          {trips.map((trip) => {
            const isActive = trip.id === activeTripId;
            return (
              <div
                key={trip.id}
                onClick={() => {
                  if (trip.id) {
                    setActiveTripId(trip.id);
                    onClose();
                    showToast(`${trip.name}`);
                  }
                }}
                className="p-3.5 rounded-2xl border flex items-center justify-between gap-2 cursor-pointer transition"
                style={{
                  background: isActive ? 'var(--app-primary-soft)' : 'var(--app-surface-2)',
                  borderColor: isActive ? 'var(--app-primary)' : 'var(--app-border)',
                }}
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold truncate" style={{ color: 'var(--app-text)' }}>
                    {trip.name}
                  </p>
                  <p className="text-xs mt-0.5 truncate" style={{ color: 'var(--app-text-3)' }}>
                    {trip.destination} • {trip.daysCount} {t('days')} • {trip.startDate}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className="text-xs font-bold"
                    style={{ color: isActive ? 'var(--app-primary)' : 'var(--app-text-3)' }}
                  >
                    {isActive ? t('active') : t('select')}
                  </span>
                  {trips.length > 1 && trip.id && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteTrip(trip.id!, trip.name);
                      }}
                      aria-label={t('deleteTrip')}
                      className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
                      style={{ background: 'var(--app-danger-soft)', color: 'var(--app-danger)' }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </BottomSheet>
  );
};
