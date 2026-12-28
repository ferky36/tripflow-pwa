import type { Activity } from '../types/models';

export interface ActivityOrderUpdate {
  id: number;
  time: string;
  sortOrder: number;
}

/**
 * Swaps two adjacent activities in a day: exchanges BOTH their sortOrder AND their time
 * so the daily schedule stays chronologically consistent.
 */
export function computeSwapWithTime(
  dayActivities: Activity[],
  index: number,
  delta: -1 | 1
): ActivityOrderUpdate[] | null {
  const targetIdx = index + delta;
  if (index < 0 || targetIdx < 0 || index >= dayActivities.length || targetIdx >= dayActivities.length) {
    return null;
  }

  const current = dayActivities[index];
  const neighbor = dayActivities[targetIdx];
  if (current.id === undefined || neighbor.id === undefined) return null;

  return [
    { id: current.id, time: neighbor.time, sortOrder: targetIdx },
    { id: neighbor.id, time: current.time, sortOrder: index },
  ];
}

/**
 * Sorts a day's activities chronologically by HH:mm time (preserving relative order on ties)
 * and returns normalized 0..N-1 sortOrder updates.
 */
export function computeChronologicalOrder(
  dayActivities: Activity[]
): Array<{ id: number; sortOrder: number }> {
  const sorted = [...dayActivities].sort(
    (a, b) => a.time.localeCompare(b.time) || a.sortOrder - b.sortOrder
  );
  const updates: Array<{ id: number; sortOrder: number }> = [];
  sorted.forEach((act, idx) => {
    if (act.id !== undefined) {
      updates.push({ id: act.id, sortOrder: idx });
    }
  });
  return updates;
}

/**
 * Checks whether any activity on a day already uses the exact same HH:mm time.
 */
export function hasTimeConflict(
  dayActivities: Activity[],
  time: string,
  excludeActivityId?: number
): boolean {
  const clean = time.trim();
  if (!clean) return false;
  return dayActivities.some((a) => a.id !== excludeActivityId && a.time === clean);
}

/**
 * Returns true if the activity's scheduled local date + HH:mm time is strictly before `now`.
 * Used for a subtle "Past schedule" hint on uncompleted stops (never auto-completes).
 */
export function isActivityPastSchedule(
  tripStartDate: string,
  dayNumber: number,
  time: string,
  now: Date = new Date()
): boolean {
  if (!tripStartDate || !/^\d{4}-\d{2}-\d{2}$/.test(tripStartDate)) return false;
  const timeMatch = time.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!timeMatch) return false;

  const [year, month, day] = tripStartDate.split('-').map(Number);
  const hours = Number(timeMatch[1]);
  const minutes = Number(timeMatch[2]);
  if (hours > 23 || minutes > 59) return false;

  const scheduled = new Date(year, month - 1, day + (Math.max(1, dayNumber) - 1), hours, minutes, 0, 0);
  if (Number.isNaN(scheduled.getTime())) return false;
  return scheduled.getTime() < now.getTime();
}
