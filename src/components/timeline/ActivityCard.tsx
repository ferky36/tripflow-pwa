import React from 'react';
import { m } from 'motion/react';
import {
  ArrowDown,
  ArrowRightLeft,
  ArrowUp,
  ExternalLink,
  MapPin,
  Pencil,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { Activity } from '../../types/models';
import { MOTION_EASE } from '../../motion/presets';
import { IconButton } from '../ui';

interface ActivityCardProps {
  activity: Activity;
  isFirst: boolean;
  isLast: boolean;
  onEdit: (activity: Activity) => void;
  onDelete: (activity: Activity) => void;
  onReorder: (delta: -1 | 1) => void;
  onMoveDay: (activity: Activity) => void;
  onOpenMaps: (activity: Activity) => void;
}

export const ActivityCard: React.FC<ActivityCardProps> = ({
  activity,
  isFirst,
  isLast,
  onEdit,
  onDelete,
  onReorder,
  onMoveDay,
  onOpenMaps,
}) => {
  const { t, formatMoney } = useApp();
  const hasCoords = typeof activity.lat === 'number' && typeof activity.lng === 'number';

  return (
    <m.div
      layout="position"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.18, ease: MOTION_EASE.standard }}
      onClick={() => onEdit(activity)}
      className="rounded-[var(--radius-lg)] p-3.5 border cursor-pointer transition-colors"
      style={{
        background: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
        boxShadow: 'var(--shadow-sm)',
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span
            className="px-2 py-0.5 rounded-[var(--radius-sm)] text-xs font-bold tabular-nums-strict"
            style={{ background: 'var(--brand-primary-soft)', color: 'var(--brand-primary)' }}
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
          <IconButton
            size="sm"
            variant="surface"
            aria-label={t('editActivity')}
            onClick={() => onEdit(activity)}
          >
            <Pencil className="w-3.5 h-3.5" />
          </IconButton>
          <IconButton
            size="sm"
            variant="danger"
            aria-label={t('delete')}
            onClick={() => onDelete(activity)}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </IconButton>
        </div>
      </div>

      <h4 className="text-sm font-bold mt-2" style={{ color: 'var(--text-primary)' }}>
        {activity.title}
      </h4>
      <p
        className="text-xs mt-1 flex items-center gap-1"
        style={{ color: 'var(--text-muted)' }}
      >
        <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{activity.location}</span>
      </p>

      {activity.notes && (
        <p
          className="text-xs mt-2 p-2.5 rounded-[var(--radius-md)] leading-relaxed"
          style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
        >
          {activity.notes}
        </p>
      )}

      <div
        className="mt-3 pt-2.5 border-t flex items-center justify-between text-xs"
        style={{ borderColor: 'var(--border-subtle)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <span className="font-bold tabular-nums-strict" style={{ color: 'var(--text-secondary)' }}>
          {activity.estimatedCost > 0 ? formatMoney(activity.estimatedCost) : 'Gratis / -'}
        </span>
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
    </m.div>
  );
};
