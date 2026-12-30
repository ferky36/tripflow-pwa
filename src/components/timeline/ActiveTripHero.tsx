import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, Map as MapIcon, Ticket } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { Activity } from '../../types/models';
import {
  getCachedPlacePhoto,
  isPhotoDisabled,
  isValidDisplayPhotoUrl,
  pickPhotoQuery,
  resolveAndPersistActivityPhoto,
} from '../../utils/placePhoto';
import { isActivityPastSchedule } from '../../utils/scheduleUtils';

interface ActiveTripHeroProps {
  activities: Activity[];
  tripStartDate: string;
  tripDestination: string;
  onOpenRoute: (activity: Activity) => void;
  onOpenTickets: () => void;
}

/**
 * Picks the smartest default focus stop for the Hero Banner:
 * 1. First stop that is NOT completed and NOT past schedule time.
 * 2. Otherwise, first stop that is NOT completed.
 * 3. Otherwise (all completed), the last stop.
 */
function pickSmartHeroIndex(activities: Activity[], startDate: string): number {
  if (activities.length === 0) return 0;

  const firstUpcoming = activities.findIndex(
    (a) => !a.completed && !isActivityPastSchedule(startDate, a.dayNumber, a.time)
  );
  if (firstUpcoming !== -1) return firstUpcoming;

  const firstUnfinished = activities.findIndex((a) => !a.completed);
  if (firstUnfinished !== -1) return firstUnfinished;

  return activities.length - 1;
}

export const ActiveTripHero: React.FC<ActiveTripHeroProps> = ({
  activities,
  tripStartDate,
  tripDestination,
  onOpenRoute,
  onOpenTickets,
}) => {
  const { t, lang } = useApp();
  const [manualSelection, setManualSelection] = useState<{
    scopeKey: string;
    activityId: number;
  } | null>(null);
  const [resolvedPhotos, setResolvedPhotos] = useState<Record<string, string | null>>({});
  const [loadedPhotoUrl, setLoadedPhotoUrl] = useState<string | null>(null);
  const [failedPhotoUrl, setFailedPhotoUrl] = useState<string | null>(null);

  const scopeKey = useMemo(
    () => activities.map((a) => `${a.id ?? a.title}:${a.completed ? 1 : 0}`).join('|'),
    [activities]
  );

  const autoIndex = useMemo(
    () => pickSmartHeroIndex(activities, tripStartDate),
    [activities, tripStartDate]
  );

  const manualIndex =
    manualSelection && manualSelection.scopeKey === scopeKey
      ? activities.findIndex((a) => a.id === manualSelection.activityId)
      : -1;

  const activeIndex = manualIndex !== -1 ? manualIndex : autoIndex;
  const activeActivity = activities[activeIndex] ?? activities[0] ?? null;
  const activePhotoQuery = activeActivity
    ? pickPhotoQuery(activeActivity.title, activeActivity.location)
    : '';
  const photoLookupKey = activeActivity
    ? `${activePhotoQuery.toLowerCase()}|${tripDestination.trim().toLowerCase()}`
    : '';
  const photoDisabled = isPhotoDisabled(activeActivity?.photoUrl);
  const validStoredPhoto = isValidDisplayPhotoUrl(activeActivity?.photoUrl)
    ? activeActivity?.photoUrl ?? null
    : null;

  useEffect(() => {
    if (!activeActivity || photoDisabled || validStoredPhoto || activeActivity.id === undefined) return;
    if (getCachedPlacePhoto(activePhotoQuery, tripDestination, activeActivity.mapsUrl) !== undefined) return;

    let cancelled = false;
    void resolveAndPersistActivityPhoto(
      activeActivity.id,
      activePhotoQuery,
      tripDestination,
      activeActivity.mapsUrl
    ).then((url) => {
      if (!cancelled) {
        setResolvedPhotos((prev) => ({ ...prev, [photoLookupKey]: url }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeActivity, activePhotoQuery, photoDisabled, photoLookupKey, tripDestination, validStoredPhoto]);

  if (!activeActivity) return null;

  const cachedPhoto = photoDisabled
    ? null
    : getCachedPlacePhoto(activePhotoQuery, tripDestination, activeActivity.mapsUrl);
  const candidatePhoto = photoDisabled
    ? null
    : validStoredPhoto ||
      (cachedPhoto !== undefined ? cachedPhoto : resolvedPhotos[photoLookupKey]) ||
      null;
  const heroPhotoUrl = candidatePhoto && candidatePhoto !== failedPhotoUrl ? candidatePhoto : null;
  const isHeroImgLoaded = Boolean(
    heroPhotoUrl && (heroPhotoUrl.startsWith('data:') || loadedPhotoUrl === heroPhotoUrl)
  );

  const allCompleted = activities.every((a) => Boolean(a.completed));
  const isActivePast =
    !activeActivity.completed &&
    isActivityPastSchedule(tripStartDate, activeActivity.dayNumber, activeActivity.time);

  const stepBy = (delta: -1 | 1) => {
    const nextIdx = (activeIndex + delta + activities.length) % activities.length;
    const nextAct = activities[nextIdx];
    if (nextAct?.id !== undefined) {
      setManualSelection({ scopeKey, activityId: nextAct.id });
    }
  };

  return (
    <div
      className="relative overflow-hidden rounded-[var(--radius-lg)] p-4 text-white"
      style={{
        background: 'linear-gradient(135deg, #0F766E 0%, #0D9488 70%, #14B8A6 100%)',
        boxShadow: 'var(--shadow-md)',
      }}
    >
      {heroPhotoUrl && (
        <>
          {!isHeroImgLoaded && (
            <div
              aria-hidden="true"
              className="absolute inset-0 skeleton-shimmer opacity-25 pointer-events-none"
            />
          )}
          <img
            src={heroPhotoUrl}
            alt=""
            aria-hidden="true"
            onLoad={() => setLoadedPhotoUrl(heroPhotoUrl)}
            onError={() => setFailedPhotoUrl(heroPhotoUrl)}
            className={`absolute inset-0 w-full h-full object-cover pointer-events-none select-none transition-opacity duration-300 ${
              isHeroImgLoaded ? 'opacity-100' : 'opacity-0'
            }`}
          />
          <div
            aria-hidden="true"
            className={`absolute inset-0 pointer-events-none transition-opacity duration-300 ${
              isHeroImgLoaded ? 'opacity-100' : 'opacity-0'
            }`}
            style={{
              background:
                'linear-gradient(180deg, rgba(6, 28, 30, 0.42) 0%, rgba(6, 28, 30, 0.86) 100%)',
            }}
          />
        </>
      )}

      <div className="relative z-10">
      {/* Top Status Row + Compact Prev/Next Stepper */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="surface-glass-hero inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold min-w-0 truncate">
          {allCompleted ? (
            <>
              <CheckCircle2 className="w-3 h-3 text-emerald-200 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {lang === 'id' ? 'Semua jadwal selesai' : 'All stops visited'}
              </span>
            </>
          ) : activeActivity.completed ? (
            <>
              <CheckCircle2 className="w-3 h-3 text-emerald-200 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {lang === 'id' ? 'Sudah disinggahi' : 'Visited'}
              </span>
            </>
          ) : isActivePast ? (
            <>
              <span className="w-1.5 h-1.5 rounded-full bg-amber-300 shrink-0" />
              <span className="truncate">
                {lang === 'id' ? 'Belum ditandai selesai' : 'Pending check-in'}
              </span>
            </>
          ) : (
            <>
              <span className="w-1.5 h-1.5 rounded-full bg-amber-300 shrink-0" />
              <span className="truncate">{t('activeTripNow')}</span>
            </>
          )}
        </span>

        {activities.length > 1 ? (
          <div className="surface-glass-hero-dark inline-flex items-center gap-0.5 rounded-lg p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => stepBy(-1)}
              aria-label={lang === 'id' ? 'Destinasi sebelumnya' : 'Previous stop'}
              className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-white/15 active:scale-95 cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-bold tabular-nums-strict px-1">
              {activeIndex + 1}/{activities.length}
            </span>
            <button
              type="button"
              onClick={() => stepBy(1)}
              aria-label={lang === 'id' ? 'Destinasi berikutnya' : 'Next stop'}
              className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-white/15 active:scale-95 cursor-pointer transition-colors"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <span className="surface-glass-hero-dark text-xs font-bold tabular-nums-strict px-2 py-0.5 rounded-lg shrink-0">
            {activeActivity.time}
          </span>
        )}
      </div>

      {/* Destination Info */}
      <h2 className="text-base font-bold leading-snug">{activeActivity.title}</h2>
      <p className="text-xs text-teal-50/90 mt-0.5 truncate tabular-nums-strict">
        {t('dayLabel')} {activeActivity.dayNumber} • {activeActivity.time} • {activeActivity.location}
      </p>

      {/* Primary Actions */}
      <div className="flex items-center gap-2 mt-3.5">
        <button
          type="button"
          onClick={() => onOpenRoute(activeActivity)}
          className="flex-1 h-10 px-3 rounded-[var(--radius-md)] bg-white text-teal-900 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition-transform"
        >
          <MapIcon className="w-3.5 h-3.5" />
          <span>{t('openRoute')}</span>
        </button>
        <button
          type="button"
          onClick={onOpenTickets}
          className="surface-glass-hero h-10 px-3.5 rounded-[var(--radius-md)] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:brightness-110 active:scale-[0.98] transition-[transform,filter]"
        >
          <Ticket className="w-3.5 h-3.5" />
          <span>{t('tickets')}</span>
        </button>
      </div>
      </div>
    </div>
  );
};
