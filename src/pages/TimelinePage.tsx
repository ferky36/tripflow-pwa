import React, { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AnimatePresence, m } from 'motion/react';
import { getStaggerTransition } from '../motion/presets';
import { Calendar, CalendarPlus, Car, Map as MapIcon, Plus, Route, Ticket, Trash2 } from 'lucide-react';
import { db } from '../db/database';
import { useApp } from '../context/AppContext';
import type { Activity, TabId, Trip } from '../types/models';
import { triggerHapticLight } from '../platform/safeArea';
import {
  computeChronologicalOrder,
  computeSwapWithTime,
  isActivityPastSchedule,
} from '../utils/scheduleUtils';
import {
  fetchHybridDayLegs,
  formatLegMetric,
  makeLegKey,
  type RouteLegMetric,
} from '../utils/routeMetrics';
import { optimizeDayRouteOrder, type RouteSlotPatch } from '../utils/routeOptimizer';
import { AppButton, ConfirmationDialog, EmptyState, IconButton, Snackbar } from '../components/ui';
import { ActivityCard } from '../components/timeline/ActivityCard';
import {
  ActivityFormSheet,
  type ActivitySubmitPayload,
} from '../components/timeline/ActivityFormSheet';
import { MoveDaySheet } from '../components/timeline/MoveDaySheet';

interface TimelinePageProps {
  trip: Trip;
  onNavigateTab: (tab: TabId) => void;
}

export const TimelinePage: React.FC<TimelinePageProps> = ({ trip, onNavigateTab }) => {
  const { t, formatMoney, showToast, lang } = useApp();
  const [selectedDay, setSelectedDay] = useState(1);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetSession, setSheetSession] = useState(0);
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null);
  const [movingActivity, setMovingActivity] = useState<Activity | null>(null);
  const [moveSheetOpen, setMoveSheetOpen] = useState(false);
  const [moveSession, setMoveSession] = useState(0);
  const [confirmDeleteDay, setConfirmDeleteDay] = useState(false);
  const [deletedUndoItem, setDeletedUndoItem] = useState<Activity | null>(null);
  const [routeUndoSnapshot, setRouteUndoSnapshot] = useState<{
    savedKm: number;
    snapshot: RouteSlotPatch[];
  } | null>(null);
  const [legMetrics, setLegMetrics] = useState<Map<string, RouteLegMetric>>(() => new Map());

  const safeSelectedDay = Math.min(selectedDay, Math.max(1, trip.daysCount));

  const activitiesQuery = useLiveQuery(async () => {
    if (!trip.id) return [];
    return db.activities.where('tripId').equals(trip.id).sortBy('sortOrder');
  }, [trip.id]);

  const activities = useMemo(() => activitiesQuery ?? [], [activitiesQuery]);

  const dayActivities = useMemo(
    () =>
      activities
        .filter((a) => a.dayNumber === safeSelectedDay)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.time.localeCompare(b.time)),
    [activities, safeSelectedDay]
  );

  useEffect(() => {
    let cancelled = false;
    void fetchHybridDayLegs(dayActivities).then((m) => {
      if (!cancelled) setLegMetrics(m);
    });
    return () => {
      cancelled = true;
    };
  }, [dayActivities]);

  const focusActivity = dayActivities[0] ?? activities[0] ?? null;
  const dayTotalCost = dayActivities.reduce((sum, a) => sum + (a.estimatedCost || 0), 0);
  const completedInDayCount = dayActivities.filter((a) => a.completed).length;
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

  const openNewSheet = () => {
    setEditingActivity(null);
    setSheetSession((s) => s + 1);
    setSheetOpen(true);
  };

  const openEditSheet = (act: Activity) => {
    setEditingActivity(act);
    setSheetSession((s) => s + 1);
    setSheetOpen(true);
  };

  const openMoveSheet = (act: Activity) => {
    setMovingActivity(act);
    setMoveSession((s) => s + 1);
    setMoveSheetOpen(true);
  };

  const normalizeDayOrder = async (tripId: number, dayNumber: number) => {
    const allInDay = (await db.activities.where('tripId').equals(tripId).toArray()).filter(
      (a) => a.dayNumber === dayNumber
    );
    const updates = computeChronologicalOrder(allInDay);
    for (const u of updates) {
      await db.activities.update(u.id, { sortOrder: u.sortOrder });
    }
  };

  const handleSaveActivity = async (payload: ActivitySubmitPayload) => {
    if (!trip.id) return;
    if (editingActivity?.id) {
      await db.activities.update(editingActivity.id, payload);
      await normalizeDayOrder(trip.id, editingActivity.dayNumber);
      showToast(lang === 'id' ? 'Aktivitas diperbarui!' : 'Activity updated!', 'success');
    } else {
      await db.activities.add({
        ...payload,
        tripId: trip.id,
        dayNumber: safeSelectedDay,
        sortOrder: dayActivities.length,
      });
      await normalizeDayOrder(trip.id, safeSelectedDay);
      showToast(lang === 'id' ? 'Aktivitas ditambahkan!' : 'Activity added!', 'success');
    }
    triggerHapticLight();
  };

  const handleDeleteActivity = async (act: Activity) => {
    if (!act.id) return;
    await db.activities.delete(act.id);
    setDeletedUndoItem(act);
    triggerHapticLight();
  };

  const handleToggleComplete = async (act: Activity) => {
    if (!act.id) return;
    await db.activities.update(act.id, { completed: !act.completed });
    triggerHapticLight();
  };

  const handleUndoDelete = async () => {
    if (!deletedUndoItem) return;
    const { id: _oldId, ...rest } = deletedUndoItem;
    await db.activities.add(rest);
    setDeletedUndoItem(null);
    showToast(lang === 'id' ? 'Aktivitas dipulihkan' : 'Activity restored', 'info');
  };

  const handleReorder = async (index: number, delta: -1 | 1) => {
    const updates = computeSwapWithTime(dayActivities, index, delta);
    if (!updates) return;

    await db.transaction('rw', db.activities, async () => {
      for (const u of updates) {
        await db.activities.update(u.id, { time: u.time, sortOrder: u.sortOrder });
      }
    });
    triggerHapticLight();
    showToast(t('swapOrderToast'), 'info');
  };

  const handleMoveToDay = async (targetDay: number, nextTime: string, createNewDay = false) => {
    if (!movingActivity?.id || !trip.id) return;
    const sourceDay = movingActivity.dayNumber;

    await db.transaction('rw', [db.trips, db.activities], async () => {
      if (createNewDay && targetDay > trip.daysCount) {
        await db.trips.update(trip.id!, { daysCount: targetDay });
      }
      await db.activities.update(movingActivity.id!, {
        dayNumber: targetDay,
        time: nextTime,
      });
      await normalizeDayOrder(trip.id!, sourceDay);
      await normalizeDayOrder(trip.id!, targetDay);
    });

    setSelectedDay(targetDay);
    triggerHapticLight();
    showToast(
      lang === 'id' ? `Dipindahkan ke Hari ${targetDay} (${nextTime})` : `Moved to Day ${targetDay} (${nextTime})`,
      'success'
    );
  };

  const handleAddDay = async () => {
    if (!trip.id) return;
    const nextCount = trip.daysCount + 1;
    await db.trips.update(trip.id, { daysCount: nextCount });
    setSelectedDay(nextCount);
    showToast(lang === 'id' ? `Hari ${nextCount} ditambahkan` : `Day ${nextCount} added`, 'success');
  };

  const handleDeleteDay = async () => {
    if (!trip.id || trip.daysCount <= 1) return;
    const dayToDelete = safeSelectedDay;
    await db.transaction('rw', [db.trips, db.activities], async () => {
      const tripActs = await db.activities.where('tripId').equals(trip.id!).toArray();
      const toRemove = tripActs.filter((a) => a.dayNumber === dayToDelete && a.id).map((a) => a.id!);
      if (toRemove.length > 0) await db.activities.bulkDelete(toRemove);

      const toShift = tripActs.filter((a) => a.dayNumber > dayToDelete && a.id);
      for (const act of toShift) {
        await db.activities.update(act.id!, { dayNumber: act.dayNumber - 1 });
      }
      await db.trips.update(trip.id!, { daysCount: trip.daysCount - 1 });
    });
    setConfirmDeleteDay(false);
    setSelectedDay(Math.max(1, dayToDelete - 1));
    showToast(
      lang === 'id' ? `Hari ${dayToDelete} dihapus` : `Day ${dayToDelete} deleted`,
      'info'
    );
  };

  const pinnedInDayCount = useMemo(
    () => dayActivities.filter((a) => typeof a.lat === 'number' && typeof a.lng === 'number').length,
    [dayActivities]
  );

  const handleOptimizeDayRoute = async () => {
    const result = optimizeDayRouteOrder(dayActivities);
    if (!result.changed) {
      showToast(
        lang === 'id' ? 'Rute hari ini sudah paling efisien!' : "Today's route is already optimal!",
        'info'
      );
      return;
    }

    await db.transaction('rw', db.activities, async () => {
      for (const patch of result.updates) {
        await db.activities.update(patch.id, {
          time: patch.time,
          sortOrder: patch.sortOrder,
        });
      }
    });
    triggerHapticLight();
    setRouteUndoSnapshot({ savedKm: result.savedKm, snapshot: result.previousSnapshot });
  };

  const handleUndoOptimizeRoute = async () => {
    if (!routeUndoSnapshot) return;
    const snap = routeUndoSnapshot.snapshot;
    await db.transaction('rw', db.activities, async () => {
      for (const patch of snap) {
        await db.activities.update(patch.id, {
          time: patch.time,
          sortOrder: patch.sortOrder,
        });
      }
    });
    setRouteUndoSnapshot(null);
    showToast(lang === 'id' ? 'Urutan rute dikembalikan' : 'Route order restored', 'info');
  };

  const openGoogleMaps = (act: Activity) => {
    if (act.mapsUrl) {
      window.open(act.mapsUrl, '_blank', 'noopener');
      return;
    }
    const query =
      act.lat && act.lng
        ? `${act.lat},${act.lng}`
        : encodeURIComponent(`${act.title}, ${act.location}`);
    window.open(`https://www.google.com/maps/search/?api=1&query=${query}`, '_blank', 'noopener');
  };

  return (
    <div className="screen-animate px-4 pt-3.5 space-y-4">
      {/* Active Trip Focus Card */}
      {focusActivity && (
        <div
          className="rounded-[var(--radius-lg)] p-4 text-white"
          style={{
            background: 'linear-gradient(135deg, #0F766E 0%, #0D9488 70%, #14B8A6 100%)',
            boxShadow: 'var(--shadow-md)',
          }}
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/20">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-300" />
              {t('activeTripNow')}
            </span>
            <span className="text-xs font-bold tabular-nums-strict bg-black/20 px-2 py-0.5 rounded-lg">
              {focusActivity.time}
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
              className="flex-1 h-10 px-3 rounded-[var(--radius-md)] bg-white text-teal-900 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition-transform"
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>{t('openRoute')}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('docs')}
              className="h-10 px-3.5 rounded-[var(--radius-md)] bg-white/20 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition-transform"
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
          const active = dayNum === safeSelectedDay;
          return (
            <button
              key={dayNum}
              type="button"
              onClick={(e) => {
                setSelectedDay(dayNum);
                e.currentTarget.scrollIntoView({
                  behavior: 'smooth',
                  inline: 'center',
                  block: 'nearest',
                });
              }}
              className="px-3.5 py-2 rounded-[var(--radius-md)] shrink-0 flex flex-col items-start cursor-pointer transition-colors min-w-[74px] min-h-[44px] focus-ring-visible"
              style={{
                background: active ? 'var(--brand-primary)' : 'var(--bg-surface)',
                color: active ? 'var(--brand-on-primary)' : 'var(--text-secondary)',
                border: `1px solid ${active ? 'var(--brand-primary)' : 'var(--border-subtle)'}`,
              }}
            >
              <span className="text-xs font-bold leading-none">
                {t('dayLabel')} {dayNum}
              </span>
              <span className="text-[10px] mt-1 opacity-80">
                {getDayDateLabel(dayNum) || `D${dayNum}`}
              </span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={handleAddDay}
          className="px-3 py-2 rounded-[var(--radius-md)] shrink-0 min-h-[44px] flex items-center gap-1 text-xs font-bold cursor-pointer transition-colors focus-ring-visible"
          style={{
            background: 'var(--bg-subtle)',
            color: 'var(--text-secondary)',
            border: '1px dashed var(--border-strong)',
          }}
        >
          <CalendarPlus className="w-3.5 h-3.5" />
          <span>{t('addDay')}</span>
        </button>
      </div>

      {/* Section Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
            {t('dayLabel')} {safeSelectedDay} — {trip.destination}
          </h3>
          <p className="text-xs tabular-nums-strict" style={{ color: 'var(--text-muted)' }}>
            {dayActivities.length} {lang === 'id' ? 'aktivitas' : 'activities'}
            {completedInDayCount > 0
              ? ` • ${completedInDayCount}/${dayActivities.length} ${lang === 'id' ? 'selesai' : 'visited'}`
              : ''}{' '}
            • Est. {formatMoney(dayTotalCost)}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {trip.daysCount > 1 && (
            <IconButton
              size="sm"
              variant="danger"
              aria-label={t('deleteDay')}
              onClick={() => setConfirmDeleteDay(true)}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </IconButton>
          )}
          <AppButton size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={openNewSheet}>
            {t('addActivity')}
          </AppButton>
        </div>
      </div>

      {/* 1-Tap Route Optimization Bar (shown when day has >= 3 pinned stops) */}
      {pinnedInDayCount >= 3 && (
        <div
          className="rounded-[var(--radius-md)] px-3 py-2 border flex items-center justify-between gap-2"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <span className="text-xs font-medium truncate" style={{ color: 'var(--text-secondary)' }}>
            {lang === 'id'
              ? `${pinnedInDayCount} titik ber-pin di hari ini`
              : `${pinnedInDayCount} pinned stops today`}
          </span>
          <AppButton
            size="sm"
            variant="secondary"
            leftIcon={<Route className="w-3.5 h-3.5" />}
            onClick={() => void handleOptimizeDayRoute()}
          >
            {lang === 'id' ? 'Optimalkan Rute' : 'Optimize Route'}
          </AppButton>
        </div>
      )}

      {/* Activity List or Empty State */}
      {dayActivities.length === 0 ? (
        <EmptyState
          icon={<Calendar className="w-7 h-7" />}
          title={t('emptyDayTitle')}
          description={t('emptyDayDesc')}
          actionLabel={t('newActivity')}
          onAction={openNewSheet}
        />
      ) : (
        <div className="space-y-2.5">
          <AnimatePresence initial={false}>
            {dayActivities.map((act, idx) => {
              const nextAct = idx < dayActivities.length - 1 ? dayActivities[idx + 1] : undefined;
              const leg = nextAct ? legMetrics.get(makeLegKey(act.id, nextAct.id)) : undefined;
              return (
                <m.div
                  key={`${safeSelectedDay}-${act.id}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={getStaggerTransition(idx)}
                  className="space-y-2"
                >
                  <ActivityCard
                    activity={act}
                    isFirst={idx === 0}
                    isLast={idx === dayActivities.length - 1}
                    isPastSchedule={
                      !act.completed &&
                      isActivityPastSchedule(trip.startDate, act.dayNumber, act.time)
                    }
                    onToggleComplete={handleToggleComplete}
                    onEdit={openEditSheet}
                    onDelete={handleDeleteActivity}
                    onReorder={(delta) => handleReorder(idx, delta)}
                    onMoveDay={openMoveSheet}
                    onOpenMaps={openGoogleMaps}
                  />
                  {leg && (
                    <div className="flex items-center justify-center">
                      <span
                        className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium tabular-nums-strict"
                        style={{
                          background: 'var(--bg-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        <Car className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>{formatLegMetric(leg, lang)}</span>
                      </span>
                    </div>
                  )}
                </m.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Add / Edit Sheet (key increments only on open so close slide-down animates smoothly) */}
      <ActivityFormSheet
        key={sheetSession}
        open={sheetOpen}
        editingActivity={editingActivity}
        destination={trip.destination}
        onClose={() => setSheetOpen(false)}
        onSave={handleSaveActivity}
        onDelete={handleDeleteActivity}
      />

      {/* Move Day Sheet (with time conflict detection, time adjustment & move to new day) */}
      <MoveDaySheet
        key={moveSession}
        open={moveSheetOpen}
        activity={movingActivity}
        daysCount={trip.daysCount}
        allActivities={activities}
        onClose={() => setMoveSheetOpen(false)}
        onMove={handleMoveToDay}
      />

      <ConfirmationDialog
        open={confirmDeleteDay}
        onClose={() => setConfirmDeleteDay(false)}
        onConfirm={handleDeleteDay}
        variant="danger"
        title={t('confirmDeleteDayTitle')}
        description={`${t('dayLabel')} ${safeSelectedDay} — ${t('confirmDeleteDayDesc')}`}
        confirmLabel={t('delete')}
        cancelLabel={t('cancel')}
      />

      <Snackbar
        open={Boolean(routeUndoSnapshot)}
        message={
          routeUndoSnapshot
            ? lang === 'id'
              ? `Rute dioptimalkan — hemat ~${routeUndoSnapshot.savedKm} km`
              : `Route optimized — saved ~${routeUndoSnapshot.savedKm} km`
            : ''
        }
        actionLabel={t('undo')}
        onAction={handleUndoOptimizeRoute}
        onClose={() => setRouteUndoSnapshot(null)}
      />

      <Snackbar
        open={Boolean(deletedUndoItem)}
        message={
          deletedUndoItem
            ? `${t('activityDeletedUndo')}: ${deletedUndoItem.title}`
            : t('activityDeletedUndo')
        }
        actionLabel={t('undo')}
        onAction={handleUndoDelete}
        onClose={() => setDeletedUndoItem(null)}
      />
    </div>
  );
};
