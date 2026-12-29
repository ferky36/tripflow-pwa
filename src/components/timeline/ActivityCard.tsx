import React, { useEffect, useState } from 'react';
import { m } from 'motion/react';
import {
  ArrowDown,
  ArrowRightLeft,
  ArrowUp,
  Check,
  Clock,
  ExternalLink,
  MapPin,
  Receipt,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { Activity } from '../../types/models';
import { MOTION_EASE } from '../../motion/presets';
import {
  getCachedPlacePhoto,
  isPhotoDisabled,
  isValidDisplayPhotoUrl,
  pickPhotoQuery,
  resolveAndPersistActivityPhoto,
} from '../../utils/placePhoto';
import { IconButton } from '../ui';

interface ActivityCardProps {
  activity: Activity;
  tripDestination?: string;
  isFirst: boolean;
  isLast: boolean;
  isPastSchedule?: boolean;
  actualSpent?: number;
  onToggleComplete: (activity: Activity) => void;
  onLogExpense?: (activity: Activity) => void;
  onEdit: (activity: Activity) => void;
  onReorder: (delta: -1 | 1) => void;
  onMoveDay: (activity: Activity) => void;
  onOpenMaps: (activity: Activity) => void;
}

export const ActivityCard: React.FC<ActivityCardProps> = ({
  activity,
  tripDestination,
  isFirst,
  isLast,
  isPastSchedule = false,
  actualSpent = 0,
  onToggleComplete,
  onLogExpense,
  onEdit,
  onReorder,
  onMoveDay,
  onOpenMaps,
}) => {
  const { t, lang, formatMoney } = useApp();
  const hasCoords = typeof activity.lat === 'number' && typeof activity.lng === 'number';
  const isCompleted = Boolean(activity.completed);
  const photoDisabled = isPhotoDisabled(activity.photoUrl);
  const lookupText = pickPhotoQuery(activity.title, activity.location);
  const validStoredPhoto = isValidDisplayPhotoUrl(activity.photoUrl) ? activity.photoUrl : null;
  const cachedPhoto = photoDisabled ? null : getCachedPlacePhoto(lookupText, tripDestination);
  const [fetchedPhoto, setFetchedPhoto] = useState<string | null>(null);
  const [fetchingPhoto, setFetchingPhoto] = useState(false);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  useEffect(() => {
    if (photoDisabled || validStoredPhoto || activity.id === undefined || cachedPhoto !== undefined) {
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setFetchingPhoto(true);
      void resolveAndPersistActivityPhoto(
        activity.id!,
        lookupText,
        tripDestination,
        activity.mapsUrl
      )
        .then((url) => {
          if (!cancelled) setFetchedPhoto(url);
        })
        .finally(() => {
          if (!cancelled) setFetchingPhoto(false);
        });
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activity.id, photoDisabled, validStoredPhoto, activity.mapsUrl, lookupText, cachedPhoto, tripDestination]);

  const resolvedAutoPhoto = photoDisabled
    ? null
    : cachedPhoto !== undefined
      ? cachedPhoto
      : fetchedPhoto;
  const candidateThumb = photoDisabled ? null : validStoredPhoto || resolvedAutoPhoto || null;
  const thumbUrl = candidateThumb && candidateThumb !== failedUrl ? candidateThumb : null;
  const isThumbLoaded = Boolean(thumbUrl && (thumbUrl.startsWith('data:') || loadedUrl === thumbUrl));
  const showThumbSlot = Boolean(thumbUrl) || fetchingPhoto;

  return (
    <m.div
      layout="position"
      transition={{ duration: 0.16, ease: MOTION_EASE.standard }}
      onClick={() => onEdit(activity)}
      className={`rounded-[var(--radius-lg)] p-3.5 border cursor-pointer transition-all active:scale-[0.99] ${isCompleted ? 'opacity-75' : ''}`}
      style={{
        background: 'var(--bg-surface)',
        borderColor: isCompleted ? 'var(--status-success)' : 'var(--border-subtle)',
        boxShadow: 'var(--shadow-sm)',
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleComplete(activity);
            }}
            aria-pressed={isCompleted}
            aria-label={
              isCompleted
                ? lang === 'id'
                  ? 'Batalkan tanda selesai'
                  : 'Mark as not visited'
                : lang === 'id'
                  ? 'Tandai sudah disinggahi'
                  : 'Mark as visited'
            }
            className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors focus-ring-visible"
            style={{
              background: isCompleted ? 'var(--status-success)' : 'var(--bg-subtle)',
              color: isCompleted ? '#FFFFFF' : 'var(--text-muted)',
              border: `1.5px solid ${isCompleted ? 'var(--status-success)' : 'var(--border-strong)'}`,
            }}
          >
            {isCompleted && <Check className="w-3.5 h-3.5 stroke-[2.75]" aria-hidden="true" />}
          </button>
          <span
            className="px-2 py-0.5 rounded-[var(--radius-sm)] text-xs font-bold tabular-nums-strict"
            style={{
              background: isCompleted ? 'var(--status-success-soft)' : 'var(--brand-primary-soft)',
              color: isCompleted ? 'var(--status-success)' : 'var(--brand-primary)',
            }}
          >
            {activity.time}
          </span>
          <span
            className="px-2 py-0.5 rounded-[var(--radius-sm)] text-[11px] font-semibold"
            style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
          >
            {activity.category}
          </span>
          {hasCoords && (
            <span
              className="px-1.5 py-0.5 rounded-[var(--radius-sm)] text-[10px] font-semibold"
              style={{ background: 'var(--status-success-soft)', color: 'var(--status-success)' }}
            >
              Pin
            </span>
          )}
          {isCompleted ? (
            <span
              className="px-1.5 py-0.5 rounded-[var(--radius-sm)] text-[10px] font-semibold"
              style={{ background: 'var(--status-success-soft)', color: 'var(--status-success)' }}
            >
              {lang === 'id' ? 'Selesai' : 'Visited'}
            </span>
          ) : isPastSchedule ? (
            <span
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[var(--radius-sm)] text-[10px] font-semibold"
              style={{ background: 'var(--bg-subtle)', color: 'var(--status-warning)' }}
            >
              <Clock className="w-2.5 h-2.5" aria-hidden="true" />
              <span>{lang === 'id' ? 'Lewat jadwal' : 'Past time'}</span>
            </span>
          ) : null}
        </div>

        {/* Action controls */}
        <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
          <IconButton
            size="sm"
            variant="ghost"
            disabled={isFirst}
            aria-label="Move up"
            onClick={() => onReorder(-1)}
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </IconButton>
          <IconButton
            size="sm"
            variant="ghost"
            disabled={isLast}
            aria-label="Move down"
            onClick={() => onReorder(1)}
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </IconButton>
          <IconButton
            size="sm"
            variant="ghost"
            aria-label={t('moveDay')}
            onClick={() => onMoveDay(activity)}
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
          </IconButton>
        </div>
      </div>

      <div className="mt-2 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h4
            className={`text-sm font-bold leading-snug ${isCompleted ? 'line-through' : ''}`}
            style={{ color: isCompleted ? 'var(--text-muted)' : 'var(--text-primary)' }}
          >
            {activity.title}
          </h4>
          <p
            className="text-xs mt-1 flex items-center gap-1"
            style={{ color: 'var(--text-muted)' }}
          >
            <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{activity.location}</span>
          </p>
        </div>
        {showThumbSlot && (
          <div
            className="relative w-14 h-14 rounded-[var(--radius-md)] overflow-hidden shrink-0 border"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-subtle)' }}
          >
            {!isThumbLoaded && (
              <div
                aria-hidden="true"
                className="absolute inset-0 skeleton-shimmer"
              />
            )}
            {thumbUrl && (
              <img
                src={thumbUrl}
                alt={activity.title}
                loading="lazy"
                onLoad={() => setLoadedUrl(thumbUrl)}
                onError={() => setFailedUrl(thumbUrl)}
                className={`w-full h-full object-cover transition-opacity duration-250 ${
                  isThumbLoaded ? 'opacity-100' : 'opacity-0'
                }`}
              />
            )}
          </div>
        )}
      </div>

      {activity.notes && (
        <p
          className="text-xs mt-2 p-2.5 rounded-[var(--radius-md)] leading-relaxed"
          style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
        >
          {activity.notes}
        </p>
      )}

      <div
        className="mt-3 pt-2.5 border-t flex items-center justify-between gap-2 text-xs flex-wrap"
        style={{ borderColor: 'var(--border-subtle)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
          <span className="font-bold tabular-nums-strict" style={{ color: 'var(--text-secondary)' }}>
            {activity.estimatedCost > 0 ? formatMoney(activity.estimatedCost) : 'Gratis / -'}
          </span>
          {actualSpent > 0 && (
            <span
              className="px-1.5 py-0.5 rounded-[var(--radius-sm)] text-[10px] font-bold tabular-nums-strict"
              style={{
                background:
                  activity.estimatedCost > 0 && actualSpent > activity.estimatedCost
                    ? 'var(--status-danger-soft)'
                    : 'var(--status-success-soft)',
                color:
                  activity.estimatedCost > 0 && actualSpent > activity.estimatedCost
                    ? 'var(--status-danger)'
                    : 'var(--status-success)',
              }}
            >
              {lang === 'id' ? 'Aktual' : 'Actual'}: {formatMoney(actualSpent)}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {onLogExpense && (
            <button
              type="button"
              onClick={() => onLogExpense(activity)}
              className="font-semibold inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] cursor-pointer hover:opacity-85 focus-ring-visible"
              style={{
                background: 'var(--bg-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <Receipt className="w-3 h-3" aria-hidden="true" />
              <span>{lang === 'id' ? '+ Biaya' : '+ Expense'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenMaps(activity)}
            className="font-semibold inline-flex items-center gap-1 cursor-pointer hover:opacity-80 focus-ring-visible rounded"
            style={{ color: 'var(--brand-primary)' }}
          >
            <span>{t('openGmaps')}</span>
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
          </button>
        </div>
      </div>
    </m.div>
  );
};
