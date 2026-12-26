import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowDown,
  ArrowRightLeft,
  ArrowUp,
  CalendarPlus,
  ExternalLink,
  Map as MapIcon,
  MapPin,
  Plus,
  Ticket,
  Trash2,
} from 'lucide-react';
import { db } from '../db/database';
import { useApp } from '../context/AppContext';
import type { Activity, ActivityCategory, TabId, Trip } from '../types/models';
import { BottomSheet } from '../components/BottomSheet';

const CATEGORIES: ActivityCategory[] = ['Wisata', 'Kuliner', 'Transport', 'Hotel', 'Belanja', 'Lainnya'];

interface TimelinePageProps {
  trip: Trip;
  onNavigateTab: (tab: TabId) => void;
}

export const TimelinePage: React.FC<TimelinePageProps> = ({ trip, onNavigateTab }) => {
  const { t, formatMoney, showToast, lang } = useApp();
  const [selectedDay, setSelectedDay] = useState(1);

  const activities =
    useLiveQuery(async () => {
      if (!trip.id) return [];
      return db.activities.where('tripId').equals(trip.id).sortBy('sortOrder');
    }, [trip.id]) ?? [];

  const dayActivities = useMemo(
    () =>
      activities
        .filter((a) => a.dayNumber === selectedDay)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.time.localeCompare(b.time)),
    [activities, selectedDay]
  );

  // Active trip focus activity: next upcoming activity today, or first activity of selected day
  const focusActivity = useMemo(() => {
    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const upcoming = dayActivities.find((a) => {
      const [h, m] = a.time.split(':').map(Number);
      return h * 60 + m >= nowMinutes;
    });
    return upcoming ?? dayActivities[0] ?? activities[0] ?? null;
  }, [dayActivities, activities]);

  const countdownLabel = useMemo(() => {
    if (!focusActivity) return '';
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const [h, m] = focusActivity.time.split(':').map(Number);
    const diff = h * 60 + m - nowMin;
    if (diff > 0 && diff < 720) {
      const hrs = Math.floor(diff / 60);
      const mins = diff % 60;
      if (hrs > 0) return lang === 'id' ? `${hrs}j ${mins}m lagi` : `in ${hrs}h ${mins}m`;
      return lang === 'id' ? `${mins} mnt lagi` : `in ${mins}m`;
    }
    return focusActivity.time;
  }, [focusActivity, lang]);

  // Add / Edit sheet state
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('09:00');
  const [category, setCategory] = useState<ActivityCategory>('Wisata');
  const [location, setLocation] = useState('');
  const [cost, setCost] = useState('');
  const [notes, setNotes] = useState('');

  // Move Day sheet state
  const [movingActivity, setMovingActivity] = useState<Activity | null>(null);

  const openNewSheet = () => {
    setEditingId(null);
    setTitle('');
    setTime('10:00');
    setCategory('Wisata');
    setLocation('');
    setCost('');
    setNotes('');
    setSheetOpen(true);
  };

  const openEditSheet = (act: Activity) => {
    setEditingId(act.id ?? null);
    setTitle(act.title);
    setTime(act.time);
    setCategory(act.category);
    setLocation(act.location);
    setCost(act.estimatedCost ? String(act.estimatedCost) : '');
    setNotes(act.notes);
    setSheetOpen(true);
  };

  const handleSaveActivity = async () => {
    if (!trip.id) return;
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      showToast(lang === 'id' ? 'Isi nama aktivitas terlebih dahulu' : 'Please enter activity name');
      return;
    }

    if (editingId) {
      await db.activities.update(editingId, {
        title: cleanTitle,
        time: time || '09:00',
        category,
        location: location.trim() || trip.destination,
        estimatedCost: Math.max(0, Number(cost) || 0),
        notes: notes.trim(),
      });
      showToast(lang === 'id' ? 'Aktivitas diperbarui!' : 'Activity updated!');
    } else {
      await db.activities.add({
        tripId: trip.id,
        dayNumber: selectedDay,
        sortOrder: dayActivities.length,
        time: time || '09:00',
        title: cleanTitle,
        category,
        location: location.trim() || trip.destination,
        estimatedCost: Math.max(0, Number(cost) || 0),
        notes: notes.trim(),
      });
      showToast(lang === 'id' ? 'Aktivitas ditambahkan!' : 'Activity added!');
    }
    setSheetOpen(false);
  };

  const handleDeleteActivity = async () => {
    if (!editingId) return;
    await db.activities.delete(editingId);
    setSheetOpen(false);
    showToast(lang === 'id' ? 'Aktivitas dihapus' : 'Activity deleted');
  };

  const handleReorder = async (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= dayActivities.length) return;
    const reordered = [...dayActivities];
    [reordered[index], reordered[targetIdx]] = [reordered[targetIdx], reordered[index]];

    await db.transaction('rw', db.activities, async () => {
      for (let i = 0; i < reordered.length; i++) {
        const id = reordered[i].id;
        if (id) await db.activities.update(id, { sortOrder: i });
      }
    });
    showToast(lang === 'id' ? 'Urutan jadwal diperbarui' : 'Order updated');
  };

  const handleMoveToDay = async (targetDay: number) => {
    if (!movingActivity?.id) return;
    const targetCount = activities.filter((a) => a.dayNumber === targetDay).length;
    await db.activities.update(movingActivity.id, {
      dayNumber: targetDay,
      sortOrder: targetCount,
    });
    setMovingActivity(null);
    setSelectedDay(targetDay);
    showToast(
      lang === 'id' ? `Dipindahkan ke Hari ${targetDay}` : `Moved to Day ${targetDay}`
    );
  };

  const handleAddDay = async () => {
    if (!trip.id) return;
    const nextCount = trip.daysCount + 1;
    await db.trips.update(trip.id, { daysCount: nextCount });
    setSelectedDay(nextCount);
    showToast(lang === 'id' ? `Hari ${nextCount} ditambahkan` : `Day ${nextCount} added`);
  };

  const openGoogleMaps = (act: Activity) => {
    const query =
      act.lat && act.lng
        ? `${act.lat},${act.lng}`
        : encodeURIComponent(`${act.title}, ${act.location}`);
    window.open(`https://www.google.com/maps/search/?api=1&query=${query}`, '_blank', 'noopener');
  };

  const dayTotalCost = dayActivities.reduce((sum, a) => sum + (a.estimatedCost || 0), 0);
  const daysArray = Array.from({ length: Math.max(1, trip.daysCount) }, (_, i) => i + 1);

  const getDayDateLabel = (dayNum: number) => {
    if (!trip.startDate) return '';
    const d = new Date(trip.startDate + 'T00:00:00');
    if (Number.isNaN(d.getTime())) return '';
    d.setDate(d.getDate() + (dayNum - 1));
    return d.toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US', {
      day: 'numeric',
      month: 'short',
    });
  };

  return (
    <div className="screen-animate px-4 pt-3.5 space-y-4">
      {/* Active Trip Focus Card */}
      {focusActivity && (
        <div
          className="rounded-2xl p-4 text-white relative overflow-hidden"
          style={{
            background: 'linear-gradient(135deg, #0F766E 0%, #0D9488 65%, #14B8A6 100%)',
            boxShadow: '0 8px 20px rgba(13, 148, 136, 0.24)',
          }}
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/20 backdrop-blur-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-300" />
              {t('activeTripNow')}
            </span>
            <span className="text-xs font-bold tabular-nums bg-black/20 px-2 py-0.5 rounded-lg">
              {countdownLabel}
            </span>
          </div>
          <h2 className="text-base font-bold leading-snug">{focusActivity.title}</h2>
          <p className="text-xs text-teal-50/90 mt-0.5 truncate">
            {focusActivity.time} • {focusActivity.location}
          </p>
          <div className="flex items-center gap-2 mt-3.5">
            <button
              type="button"
              onClick={() => onNavigateTab('map')}
              className="flex-1 h-9 px-3 rounded-xl bg-white text-teal-900 text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm hover:bg-teal-50 transition cursor-pointer"
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>{t('openRoute')}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('docs')}
              className="h-9 px-3.5 rounded-xl bg-white/20 text-white text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-white/30 transition cursor-pointer"
            >
              <Ticket className="w-3.5 h-3.5" />
              <span>{t('tickets')}</span>
            </button>
          </div>
        </div>
      )}

      {/* Horizontal Day Switcher */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {daysArray.map((dayNum) => {
          const active = dayNum === selectedDay;
          return (
            <button
              key={dayNum}
              type="button"
              onClick={() => setSelectedDay(dayNum)}
              className="px-3.5 py-2 rounded-xl shrink-0 flex flex-col items-start cursor-pointer transition min-w-[74px]"
              style={{
                background: active ? 'var(--app-primary)' : 'var(--app-surface)',
                color: active ? '#FFFFFF' : 'var(--app-text-2)',
                border: `1px solid ${active ? 'var(--app-primary)' : 'var(--app-border)'}`,
              }}
            >
              <span className="text-xs font-bold leading-none">
                {t('dayLabel')} {dayNum}
              </span>
              <span className="text-[10px] mt-1 opacity-80">{getDayDateLabel(dayNum) || `D${dayNum}`}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={handleAddDay}
          className="px-3 py-2 rounded-xl shrink-0 h-[44px] flex items-center gap-1 text-xs font-bold cursor-pointer transition"
          style={{
            background: 'var(--app-surface-2)',
            color: 'var(--app-text-2)',
            border: '1px dashed var(--app-border)',
          }}
        >
          <CalendarPlus className="w-3.5 h-3.5" />
          <span>{t('addDay')}</span>
        </button>
      </div>

      {/* Section Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold" style={{ color: 'var(--app-text)' }}>
            {t('dayLabel')} {selectedDay} — {trip.destination}
          </h3>
          <p className="text-xs" style={{ color: 'var(--app-text-3)' }}>
            {dayActivities.length} {lang === 'id' ? 'aktivitas' : 'activities'} • Est.{' '}
            {formatMoney(dayTotalCost)}
          </p>
        </div>
        <button
          type="button"
          onClick={openNewSheet}
          className="h-9 px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition hover:opacity-90"
          style={{ background: 'var(--app-primary-soft)', color: 'var(--app-primary)' }}
        >
          <Plus className="w-4 h-4" />
          <span>{t('addActivity')}</span>
        </button>
      </div>

      {/* Activity List or Empty State */}
      {dayActivities.length === 0 ? (
        <div
          className="rounded-2xl p-6 border text-center space-y-2.5"
          style={{ background: 'var(--app-surface)', borderColor: 'var(--app-border)' }}
        >
          <p className="text-sm font-bold">{t('emptyDayTitle')}</p>
          <p className="text-xs" style={{ color: 'var(--app-text-3)' }}>
            {t('emptyDayDesc')}
          </p>
          <button
            type="button"
            onClick={openNewSheet}
            className="mt-2 px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer"
            style={{ background: 'var(--app-primary)' }}
          >
            + {t('newActivity')}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {dayActivities.map((act, idx) => (
            <div
              key={act.id}
              onClick={() => openEditSheet(act)}
              className="rounded-2xl p-3.5 border transition cursor-pointer"
              style={{
                background: 'var(--app-surface)',
                borderColor: 'var(--app-border)',
                boxShadow: 'var(--app-shadow)',
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className="px-2 py-0.5 rounded-lg text-xs font-bold tabular-nums"
                    style={{ background: 'var(--app-primary-soft)', color: 'var(--app-primary)' }}
                  >
                    {act.time}
                  </span>
                  <span
                    className="px-2 py-0.5 rounded-lg text-[11px] font-semibold"
                    style={{ background: 'var(--app-surface-2)', color: 'var(--app-text-2)' }}
                  >
                    {act.category}
                  </span>
                </div>

                {/* Re-order & Move Day controls */}
                <div
                  className="flex items-center gap-1 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleReorder(idx, -1)}
                    aria-label="Move up"
                    className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer disabled:opacity-30"
                    style={{ background: 'var(--app-surface-2)', color: 'var(--app-text-2)' }}
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === dayActivities.length - 1}
                    onClick={() => handleReorder(idx, 1)}
                    aria-label="Move down"
                    className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer disabled:opacity-30"
                    style={{ background: 'var(--app-surface-2)', color: 'var(--app-text-2)' }}
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setMovingActivity(act)}
                    aria-label={t('moveDay')}
                    className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
                    style={{ background: 'var(--app-surface-2)', color: 'var(--app-text-2)' }}
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <h4 className="text-sm font-bold mt-2" style={{ color: 'var(--app-text)' }}>
                {act.title}
              </h4>
              <p
                className="text-xs mt-1 flex items-center gap-1"
                style={{ color: 'var(--app-text-3)' }}
              >
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{act.location}</span>
              </p>

              {act.notes && (
                <p
                  className="text-xs mt-2 p-2.5 rounded-xl leading-relaxed"
                  style={{ background: 'var(--app-surface-2)', color: 'var(--app-text-2)' }}
                >
                  {act.notes}
                </p>
              )}

              <div
                className="mt-3 pt-2.5 border-t flex items-center justify-between text-xs"
                style={{ borderColor: 'var(--app-border)' }}
                onClick={(e) => e.stopPropagation()}
              >
                <span className="font-bold tabular-nums" style={{ color: 'var(--app-text-2)' }}>
                  {act.estimatedCost > 0 ? formatMoney(act.estimatedCost) : 'Gratis / -'}
                </span>
                <button
                  type="button"
                  onClick={() => openGoogleMaps(act)}
                  className="font-bold inline-flex items-center gap-1 cursor-pointer"
                  style={{ color: 'var(--app-primary)' }}
                >
                  <span>{t('openGmaps')}</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Activity BottomSheet */}
      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editingId ? t('editActivity') : t('newActivity')}
        footer={
          <div className="flex gap-2.5">
            {editingId && (
              <button
                type="button"
                onClick={handleDeleteActivity}
                aria-label={t('delete')}
                className="h-[46px] px-4 rounded-xl text-sm font-bold flex items-center justify-center cursor-pointer"
                style={{ background: 'var(--app-danger-soft)', color: 'var(--app-danger)' }}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={handleSaveActivity}
              className="flex-1 h-[46px] rounded-xl text-sm font-bold text-white cursor-pointer"
              style={{ background: 'var(--app-primary)' }}
            >
              {t('saveTimeline')}
            </button>
          </div>
        }
      >
        <div className="space-y-3.5 pt-1">
          <div className="field-group">
            <label htmlFor="act-title" className="field-label">{t('activityTitle')}</label>
            <input
              id="act-title"
              type="text"
              className="field-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Sunset di Pura Uluwatu"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="field-group">
              <label htmlFor="act-time" className="field-label">{t('time')}</label>
              <input
                id="act-time"
                type="time"
                className="field-input"
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </div>
            <div className="field-group">
              <label htmlFor="act-cat" className="field-label">{t('category')}</label>
              <div className="select-wrap">
                <select
                  id="act-cat"
                  className="field-select"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ActivityCategory)}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="field-group">
            <label htmlFor="act-loc" className="field-label">{t('location')}</label>
            <input
              id="act-loc"
              type="text"
              className="field-input"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Contoh: Pecatu, Kuta Selatan"
            />
          </div>

          <div className="field-group">
            <label htmlFor="act-cost" className="field-label">{t('estimatedCost')}</label>
            <input
              id="act-cost"
              type="number"
              min={0}
              className="field-input"
              value={cost}
              onChange={(e) => setCost(e.target.value)}
              placeholder="150000"
            />
          </div>

          <div className="field-group">
            <label htmlFor="act-notes" className="field-label">{t('notes')}</label>
            <textarea
              id="act-notes"
              className="field-textarea"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Bawa jaket tipis atau pesan tiket online lebih awal..."
            />
          </div>
        </div>
      </BottomSheet>

      {/* Move Day BottomSheet */}
      <BottomSheet
        open={Boolean(movingActivity)}
        onClose={() => setMovingActivity(null)}
        title={t('moveDay')}
      >
        <div className="space-y-2 pt-1">
          <p className="text-xs mb-3" style={{ color: 'var(--app-text-3)' }}>
            {movingActivity?.title}
          </p>
          <div className="grid grid-cols-3 gap-2">
            {daysArray.map((d) => {
              const current = movingActivity?.dayNumber === d;
              return (
                <button
                  key={d}
                  type="button"
                  disabled={current}
                  onClick={() => handleMoveToDay(d)}
                  className="h-11 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-40"
                  style={{
                    background: current ? 'var(--app-primary-soft)' : 'var(--app-surface-2)',
                    color: current ? 'var(--app-primary)' : 'var(--app-text)',
                  }}
                >
                  {t('dayLabel')} {d}
                </button>
              );
            })}
          </div>
        </div>
      </BottomSheet>
    </div>
  );
};
