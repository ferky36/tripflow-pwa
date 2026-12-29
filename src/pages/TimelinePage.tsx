import React, { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { m } from 'motion/react';
import { MOTION_EASE } from '../motion/presets';
import { Calendar, CalendarPlus, Car, CheckCircle2, ChevronDown, Plus, Route, Trash2 } from 'lucide-react';
import { db } from '../db/database';
import { useApp } from '../context/AppContext';
import type { Activity, TabId, Trip } from '../types/models';
import { SAFE_AREA_TOP, triggerHapticLight } from '../platform/safeArea';
import {
  computeChronologicalOrder,
  computeSwapWithTime,
  isActivityPastSchedule,
} from '../utils/scheduleUtils';
import {
  fetchHybridDayLegs,
  formatLegMetric,
  getDayColor,
  makeLegKey,
  type RouteLegMetric,
} from '../utils/routeMetrics';
import { optimizeDayRouteOrder, type RouteSlotPatch } from '../utils/routeOptimizer';
import { AppButton, ConfirmationDialog, EmptyState, IconButton, Snackbar } from '../components/ui';
import { ActivityCard } from '../components/timeline/ActivityCard';
import { ActiveTripHero } from '../components/timeline/ActiveTripHero';
import {
  ActivityFormSheet,
  type ActivitySubmitPayload,
} from '../components/timeline/ActivityFormSheet';
import { MoveDaySheet } from '../components/timeline/MoveDaySheet';
import {
  ExpenseFormSheet,
  type ExpenseInitialDraft,
  type ExpenseSubmitPayload,
} from '../components/budget/ExpenseFormSheet';
import { mapActivityCategoryToExpenseCategory } from '../utils/budgetAnalytics';
import { pickPhotoQuery, resolveAndPersistActivityPhoto } from '../utils/placePhoto';

interface TimelinePageProps {
  trip: Trip;
  onNavigateTab: (tab: TabId) => void;
  onOpenRouteForActivity?: (activity: Activity) => void;
}

export const TimelinePage: React.FC<TimelinePageProps> = ({
  trip,
  onNavigateTab,
  onOpenRouteForActivity,
}) => {
  const { t, formatMoney, showToast, lang } = useApp();
  const [selectedDay, setSelectedDay] = useState(1); // 0 = All Days
  const [expandedCompletedDays, setExpandedCompletedDays] = useState<Record<number, boolean>>({});
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetSession, setSheetSession] = useState(0);
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null);
  const [movingActivity, setMovingActivity] = useState<Activity | null>(null);
  const [moveSheetOpen, setMoveSheetOpen] = useState(false);
  const [moveSession, setMoveSession] = useState(0);
  const [expenseSheetOpen, setExpenseSheetOpen] = useState(false);
  const [expenseSession, setExpenseSession] = useState(0);
  const [expenseDraft, setExpenseDraft] = useState<ExpenseInitialDraft | null>(null);
  const [confirmDeleteDay, setConfirmDeleteDay] = useState(false);
  const [deletedUndoItem, setDeletedUndoItem] = useState<Activity | null>(null);
  const [routeUndoSnapshot, setRouteUndoSnapshot] = useState<{
    savedKm: number;
    snapshot: RouteSlotPatch[];
  } | null>(null);
  const [legMetrics, setLegMetrics] = useState<Map<string, RouteLegMetric>>(() => new Map());

  const safeSelectedDay =
    selectedDay === 0 ? 0 : Math.min(selectedDay, Math.max(1, trip.daysCount));

  const activitiesQuery = useLiveQuery(async () => {
    if (!trip.id) return [];
    return db.activities.where('tripId').equals(trip.id).sortBy('sortOrder');
  }, [trip.id]);

  const membersQuery = useLiveQuery(async () => {
    if (!trip.id) return [];
    return db.members.where('tripId').equals(trip.id).toArray();
  }, [trip.id]);

  const expensesQuery = useLiveQuery(async () => {
    if (!trip.id) return [];
    return db.expenses.where('tripId').equals(trip.id).toArray();
  }, [trip.id]);

  const activities = useMemo(() => activitiesQuery ?? [], [activitiesQuery]);
  const members = useMemo(() => membersQuery ?? [], [membersQuery]);
  const expenses = useMemo(() => expensesQuery ?? [], [expensesQuery]);

  const actualByActivityId = useMemo(() => {
    const map = new Map<number, number>();
    for (const exp of expenses) {
      if (typeof exp.activityId === 'number') {
        map.set(exp.activityId, (map.get(exp.activityId) ?? 0) + Math.max(0, exp.amount || 0));
      }
    }
    return map;
  }, [expenses]);

  const actualByDayNumber = useMemo(() => {
    const actDayMap = new Map<number, number>();
    for (const a of activities) {
      if (typeof a.id === 'number') actDayMap.set(a.id, a.dayNumber);
    }
    const map = new Map<number, number>();
    for (const exp of expenses) {
      const day =
        typeof exp.dayNumber === 'number' && exp.dayNumber >= 1
          ? exp.dayNumber
          : typeof exp.activityId === 'number'
            ? actDayMap.get(exp.activityId)
            : undefined;
      if (typeof day === 'number' && day >= 1) {
        map.set(day, (map.get(day) ?? 0) + Math.max(0, exp.amount || 0));
      }
    }
    return map;
  }, [activities, expenses]);

  const dayActivities = useMemo(() => {
    if (safeSelectedDay === 0) {
      return [...activities].sort(
        (a, b) => a.dayNumber - b.dayNumber || a.sortOrder - b.sortOrder || a.time.localeCompare(b.time)
      );
    }
    return activities
      .filter((a) => a.dayNumber === safeSelectedDay)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.time.localeCompare(b.time));
  }, [activities, safeSelectedDay]);

  useEffect(() => {
    let cancelled = false;
    const loadLegs = async () => {
      if (safeSelectedDay !== 0) {
        const m = await fetchHybridDayLegs(dayActivities);
        if (!cancelled) setLegMetrics(m);
        return;
      }
      const byDay = new Map<number, Activity[]>();
      for (const act of dayActivities) {
        const arr = byDay.get(act.dayNumber) ?? [];
        arr.push(act);
        byDay.set(act.dayNumber, arr);
      }
      const merged = new Map<string, RouteLegMetric>();
      const results = await Promise.all(
        Array.from(byDay.values()).map((list) => fetchHybridDayLegs(list))
      );
      if (cancelled) return;
      for (const map of results) {
        map.forEach((v, k) => merged.set(k, v));
      }
      setLegMetrics(merged);
    };
    void loadLegs();
    return () => {
      cancelled = true;
    };
  }, [dayActivities, safeSelectedDay]);

  const heroActivities = dayActivities.length > 0 ? dayActivities : activities;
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

  const openLogExpenseForActivity = (act: Activity) => {
    setExpenseDraft({
      title: act.title,
      amount: act.estimatedCost > 0 ? act.estimatedCost : undefined,
      category: mapActivityCategoryToExpenseCategory(act.category),
      dayNumber: act.dayNumber,
      activityId: act.id,
    });
    setExpenseSession((s) => s + 1);
    setExpenseSheetOpen(true);
  };

  const handleSaveQuickExpense = async (payload: ExpenseSubmitPayload) => {
    if (!trip.id) return;
    await db.expenses.add({
      title: payload.title,
      amount: payload.amount,
      category: payload.category,
      dayNumber: payload.dayNumber,
      activityId: payload.activityId,
      paidByMemberId: payload.paidByMemberId,
      splitAmongMemberIds: payload.splitAmongMemberIds,
      splitMode: payload.splitMode,
      exactShares: payload.exactShares,
      items: payload.items,
      taxPercent: payload.taxPercent,
      servicePercent: payload.servicePercent,
      discountAmount: payload.discountAmount,
      discountType: payload.discountType,
      discountValue: payload.discountValue,
      tripId: trip.id,
      date: new Date().toISOString().slice(0, 10),
    });
    triggerHapticLight();
    showToast(
      lang === 'id' ? 'Biaya aktual dicatat ke Budget!' : 'Actual expense logged to Budget!',
      'success'
    );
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
    let savedId: number | undefined;
    if (editingActivity?.id) {
      savedId = editingActivity.id;
      await db.activities.update(editingActivity.id, payload);
      await normalizeDayOrder(trip.id, editingActivity.dayNumber);
      showToast(lang === 'id' ? 'Aktivitas diperbarui!' : 'Activity updated!', 'success');
    } else {
      const targetDay = safeSelectedDay === 0 ? 1 : safeSelectedDay;
      const countInTarget = activities.filter((a) => a.dayNumber === targetDay).length;
      savedId = await db.activities.add({
        ...payload,
        tripId: trip.id,
        dayNumber: targetDay,
        sortOrder: countInTarget,
      });
      await normalizeDayOrder(trip.id, targetDay);
      showToast(lang === 'id' ? 'Aktivitas ditambahkan!' : 'Activity added!', 'success');
    }
    triggerHapticLight();

    // Event-driven 1x background photo fetch & persist to Dexie (0 hits while typing)
    if (savedId !== undefined && !payload.photoUrl) {
      void resolveAndPersistActivityPhoto(
        savedId,
        pickPhotoQuery(payload.title, payload.location),
        trip.destination,
        payload.mapsUrl
      );
    }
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

  const handleReorder = async (index: number, delta: -1 | 1, dayList: Activity[] = dayActivities) => {
    const updates = computeSwapWithTime(dayList, index, delta);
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
      {/* Smart Active Trip Focus Card (auto-skips visited/past + Prev/Next) */}
      <ActiveTripHero
        activities={heroActivities}
        tripStartDate={trip.startDate}
        tripDestination={trip.destination}
        onOpenRoute={(act) => {
          if (onOpenRouteForActivity) {
            onOpenRouteForActivity(act);
          } else {
            onNavigateTab('map');
          }
        }}
        onOpenTickets={() => onNavigateTab('docs')}
      />

      {/* Horizontal Day Switcher (All Days + Day 1..N + Add Day) */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        <button
          type="button"
          onClick={(e) => {
            setSelectedDay(0);
            e.currentTarget.scrollIntoView({
              behavior: 'smooth',
              inline: 'center',
              block: 'nearest',
            });
          }}
          className="px-3.5 py-2 rounded-[var(--radius-md)] shrink-0 flex flex-col items-start cursor-pointer transition-colors min-w-[78px] min-h-[44px] focus-ring-visible"
          style={{
            background: safeSelectedDay === 0 ? 'var(--brand-primary)' : 'var(--bg-surface)',
            color: safeSelectedDay === 0 ? 'var(--brand-on-primary)' : 'var(--text-secondary)',
            border: `1px solid ${safeSelectedDay === 0 ? 'var(--brand-primary)' : 'var(--border-subtle)'}`,
          }}
        >
          <span className="text-xs font-bold leading-none">{t('allDays')}</span>
          <span className="text-[10px] mt-1 opacity-80">
            {trip.daysCount} {t('days')}
          </span>
        </button>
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
            {safeSelectedDay === 0
              ? `${t('allDays')} — ${trip.destination}`
              : `${t('dayLabel')} ${safeSelectedDay} — ${trip.destination}`}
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
          {safeSelectedDay > 0 && trip.daysCount > 1 && (
            <IconButton
              size="sm"
              variant="danger"
              aria-label={t('deleteDay')}
              onClick={() => setConfirmDeleteDay(true)}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </IconButton>
          )}
          {dayActivities.length > 0 && (
            <AppButton size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={openNewSheet}>
              {t('addActivity')}
            </AppButton>
          )}
        </div>
      </div>

      {/* 1-Tap Route Optimization Bar (shown when single day has >= 3 pinned stops) */}
      {safeSelectedDay > 0 && pinnedInDayCount >= 3 && (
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
      <m.div
        key={`day-view-${safeSelectedDay}`}
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.16, ease: MOTION_EASE.standard }}
      >
      {dayActivities.length === 0 ? (
        <EmptyState
          icon={<Calendar className="w-7 h-7" />}
          title={t('emptyDayTitle')}
          description={t('emptyDayDesc')}
          actionLabel={t('newActivity')}
          onAction={openNewSheet}
        />
      ) : safeSelectedDay === 0 ? (
        <div className="space-y-4">
          {daysArray.map((dayNum) => {
            const groupItems = dayActivities.filter((a) => a.dayNumber === dayNum);
            if (groupItems.length === 0) return null;
            const groupEst = groupItems.reduce((s, a) => s + (a.estimatedCost || 0), 0);
            const dateLabel = getDayDateLabel(dayNum);
            const isDayAllCompleted = groupItems.every((a) => Boolean(a.completed));
            const isExpanded = Boolean(expandedCompletedDays[dayNum]);

            const renderDayItems = () => (
              <div className="space-y-2.5">
                {groupItems.map((act, idx) => {
                  const nextAct = idx < groupItems.length - 1 ? groupItems[idx + 1] : undefined;
                  const leg = nextAct ? legMetrics.get(makeLegKey(act.id, nextAct.id)) : undefined;
                  return (
                    <div key={`all-${dayNum}-${act.id}`} className="space-y-2">
                      <ActivityCard
                        activity={act}
                        tripDestination={trip.destination}
                        isFirst={idx === 0}
                        isLast={idx === groupItems.length - 1}
                        isPastSchedule={
                          !act.completed &&
                          isActivityPastSchedule(trip.startDate, act.dayNumber, act.time)
                        }
                        actualSpent={act.id !== undefined ? actualByActivityId.get(act.id) ?? 0 : 0}
                        onToggleComplete={handleToggleComplete}
                        onLogExpense={openLogExpenseForActivity}
                        onEdit={openEditSheet}
                        onReorder={(delta) => handleReorder(idx, delta, groupItems)}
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
                    </div>
                  );
                })}
              </div>
            );

            if (isDayAllCompleted) {
              const groupActual = actualByDayNumber.get(dayNum) ?? 0;
              const isOverEst = groupEst > 0 && groupActual > groupEst;
              return (
                <div key={dayNum}>
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() =>
                      setExpandedCompletedDays((prev) => ({ ...prev, [dayNum]: !prev[dayNum] }))
                    }
                    className="w-full min-h-[52px] px-3.5 py-2.5 rounded-[var(--radius-lg)] border flex items-center justify-between gap-2 text-left cursor-pointer transition-all active:scale-[0.99] focus-ring-visible"
                    style={{
                      background: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      boxShadow: 'var(--shadow-sm)',
                    }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CheckCircle2
                        className="w-4 h-4 shrink-0"
                        style={{ color: 'var(--status-success)' }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className="text-xs font-bold"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {t('dayLabel')} {dayNum}
                            {dateLabel ? ` • ${dateLabel}` : ''}
                          </span>
                          <span
                            className="px-1.5 py-0.5 rounded-[var(--radius-sm)] text-[10px] font-semibold"
                            style={{
                              background: 'var(--status-success-soft)',
                              color: 'var(--status-success)',
                            }}
                          >
                            {lang === 'id' ? 'Selesai' : 'Completed'}
                          </span>
                        </div>
                        <p
                          className="text-[11px] mt-0.5 tabular-nums-strict flex items-center gap-1 flex-wrap"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <span>
                            {groupItems.length} {lang === 'id' ? 'aktivitas' : 'stops'} • Est.{' '}
                            {formatMoney(groupEst)}
                          </span>
                          <span>•</span>
                          <span
                            className="font-semibold"
                            style={{
                              color:
                                groupActual === 0
                                  ? 'var(--text-muted)'
                                  : isOverEst
                                    ? 'var(--status-danger)'
                                    : 'var(--status-success)',
                            }}
                          >
                            {lang === 'id' ? 'Aktual' : 'Actual'} {formatMoney(groupActual)}
                          </span>
                        </p>
                      </div>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                        isExpanded ? 'rotate-180' : ''
                      }`}
                      style={{ color: 'var(--text-muted)' }}
                      aria-hidden="true"
                    />
                  </button>

                  <div
                    className={`grid transition-[grid-template-rows,opacity] duration-250 ease-out ${
                      isExpanded
                        ? 'grid-rows-[1fr] opacity-100 mt-2.5'
                        : 'grid-rows-[0fr] opacity-0 pointer-events-none'
                    }`}
                  >
                    <div className="overflow-hidden min-h-0 space-y-2.5">
                      {renderDayItems()}
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <div key={dayNum} className="space-y-2.5">
                <div
                  className="sticky z-[15] -mx-4 px-4 py-2 border-y surface-glass flex items-center justify-between gap-2"
                  style={{ top: `calc(61px + ${SAFE_AREA_TOP})` }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ background: getDayColor(dayNum) }}
                      aria-hidden="true"
                    />
                    <span className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                      {t('dayLabel')} {dayNum}
                      {dateLabel ? ` • ${dateLabel}` : ''}
                    </span>
                  </div>
                  <span
                    className="text-[11px] font-semibold tabular-nums-strict shrink-0"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {groupItems.length} {lang === 'id' ? 'aktivitas' : 'stops'} • Est.{' '}
                    {formatMoney(groupEst)}
                  </span>
                </div>
                {renderDayItems()}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2.5">
          {dayActivities.map((act, idx) => {
            const nextAct = idx < dayActivities.length - 1 ? dayActivities[idx + 1] : undefined;
            const leg = nextAct ? legMetrics.get(makeLegKey(act.id, nextAct.id)) : undefined;
            return (
              <div key={`${safeSelectedDay}-${act.id}`} className="space-y-2">
                <ActivityCard
                  activity={act}
                  tripDestination={trip.destination}
                  isFirst={idx === 0}
                  isLast={idx === dayActivities.length - 1}
                  isPastSchedule={
                    !act.completed &&
                    isActivityPastSchedule(trip.startDate, act.dayNumber, act.time)
                  }
                  actualSpent={act.id !== undefined ? actualByActivityId.get(act.id) ?? 0 : 0}
                  onToggleComplete={handleToggleComplete}
                  onLogExpense={openLogExpenseForActivity}
                  onEdit={openEditSheet}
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
              </div>
            );
          })}
        </div>
      )}
      </m.div>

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

      {/* Quick Log Actual Expense directly from a Schedule Activity */}
      <ExpenseFormSheet
        key={`schedule-exp-${expenseSession}`}
        open={expenseSheetOpen}
        editingExpense={null}
        initialDraft={expenseDraft}
        daysCount={trip.daysCount}
        members={members}
        onClose={() => setExpenseSheetOpen(false)}
        onSave={handleSaveQuickExpense}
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
