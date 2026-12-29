import React from 'react';
import { ChevronDown, MapPin, Settings, Share2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Trip } from '../types/models';
import { SAFE_AREA_TOP } from '../platform/safeArea';
import { IconButton } from './ui';

interface AppHeaderProps {
  activeTrip: Trip | undefined;
  memberCount: number;
  onOpenTrips: () => void;
  onOpenShare: () => void;
  onOpenSettings: () => void;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  activeTrip,
  memberCount,
  onOpenTrips,
  onOpenShare,
  onOpenSettings,
}) => {
  const { t, lang } = useApp();

  return (
    <header
      className="sticky top-0 shrink-0 px-4 pb-2.5 flex items-center justify-between gap-2 border-b surface-glass"
      style={{
        zIndex: 'var(--z-nav)',
        paddingTop: `calc(10px + ${SAFE_AREA_TOP})`,
      }}
    >
      <button
        type="button"
        onClick={onOpenTrips}
        className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer rounded-[var(--radius-md)] focus-ring-visible"
      >
        <div
          className="w-10 h-10 rounded-[var(--radius-md)] flex items-center justify-center shrink-0"
          style={{
            background: 'var(--brand-primary-soft)',
            color: 'var(--brand-primary)',
          }}
        >
          <MapPin className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1">
            <span
              className="text-sm font-bold truncate"
              style={{ color: 'var(--text-primary)' }}
            >
              {activeTrip?.name ?? 'TripFlow'}
            </span>
            <ChevronDown
              className="w-4 h-4 shrink-0"
              style={{ color: 'var(--text-muted)' }}
              aria-hidden="true"
            />
          </div>
          <div
            className="flex items-center gap-1.5 text-[11px] font-medium"
            style={{ color: 'var(--text-muted)' }}
          >
            <span className="tabular-nums-strict">
              {activeTrip
                ? `${activeTrip.daysCount} ${t('days')} • ${memberCount || 1} ${t('people')}`
                : lang === 'id'
                  ? 'Belum ada trip'
                  : 'No trips yet'}
            </span>
            <span
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[var(--radius-sm)] text-[10px] font-semibold"
              style={{
                background: 'var(--status-success-soft)',
                color: 'var(--status-success)',
              }}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-current" />
              {t('offlineBadge')}
            </span>
          </div>
        </div>
      </button>

      <div className="flex items-center gap-1.5 shrink-0">
        <IconButton
          size="sm"
          variant="surface"
          aria-label={t('shareTitle')}
          onClick={onOpenShare}
        >
          <Share2 className="w-[17px] h-[17px]" />
        </IconButton>
        <IconButton
          size="sm"
          variant="surface"
          aria-label={t('settingsTitle')}
          onClick={onOpenSettings}
        >
          <Settings className="w-[17px] h-[17px]" />
        </IconButton>
      </div>
    </header>
  );
};
