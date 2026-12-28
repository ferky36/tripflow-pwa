import React, { useState } from 'react';
import { AlertTriangle, CalendarPlus } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { Activity } from '../../types/models';
import { hasTimeConflict } from '../../utils/scheduleUtils';
import { BottomSheet } from '../BottomSheet';
import { AppButton, FormField } from '../ui';

interface MoveDaySheetProps {
  open: boolean;
  activity: Activity | null;
  daysCount: number;
  allActivities: Activity[];
  onClose: () => void;
  onMove: (targetDay: number, nextTime: string, createNewDay?: boolean) => Promise<void>;
}

export const MoveDaySheet: React.FC<MoveDaySheetProps> = ({
  open,
  activity,
  daysCount,
  allActivities,
  onClose,
  onMove,
}) => {
  const { t, lang } = useApp();
  const [nextTime, setNextTime] = useState(activity?.time ?? '10:00');
  const [moving, setMoving] = useState(false);

  const daysArray = Array.from({ length: Math.max(1, daysCount) }, (_, i) => i + 1);

  const handleSelectDay = async (targetDay: number, createNewDay = false) => {
    setMoving(true);
    try {
      await onMove(targetDay, nextTime || activity?.time || '09:00', createNewDay);
      onClose();
    } finally {
      setMoving(false);
    }
  };

  return (
    <BottomSheet open={open} onClose={onClose} title={t('moveDay')}>
      <div className="space-y-4 pt-1">
        {activity && (
          <div
            className="p-3 rounded-[var(--radius-md)] border"
            style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
          >
            <p className="text-sm font-semibold truncate">{activity.title}</p>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              {t('dayLabel')} {activity.dayNumber} • {activity.time}
            </p>
          </div>
        )}

        <FormField label={t('targetTime')}>
          <input
            type="time"
            className="field-input"
            value={nextTime}
            onChange={(e) => setNextTime(e.target.value)}
          />
        </FormField>

        <div className="space-y-2">
          {daysArray.map((dayNum) => {
            const isCurrent = activity?.dayNumber === dayNum;
            const targetList = allActivities.filter((a) => a.dayNumber === dayNum);
            const conflict =
              !isCurrent && hasTimeConflict(targetList, nextTime, activity?.id);

            return (
              <button
                key={dayNum}
                type="button"
                disabled={isCurrent || moving}
                onClick={() => handleSelectDay(dayNum, false)}
                className="w-full p-3 rounded-[var(--radius-md)] border flex items-center justify-between gap-2 text-left cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed focus-ring-visible"
                style={{
                  background: isCurrent ? 'var(--brand-primary-soft)' : 'var(--bg-surface)',
                  borderColor: conflict
                    ? 'var(--status-warning)'
                    : isCurrent
                    ? 'var(--brand-primary)'
                    : 'var(--border-subtle)',
                }}
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold">
                    {t('dayLabel')} {dayNum}
                    {isCurrent ? ` (${t('active')})` : ''}
                  </p>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {targetList.length} {lang === 'id' ? 'aktivitas' : 'activities'}
                  </p>
                </div>

                {conflict && (
                  <span
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] text-[11px] font-semibold shrink-0"
                    style={{
                      background: 'var(--status-warning-soft)',
                      color: 'var(--status-warning)',
                    }}
                  >
                    <AlertTriangle className="w-3 h-3" />
                    <span>
                      {t('timeConflict')} {nextTime}
                    </span>
                  </span>
                )}
              </button>
            );
          })}

          <AppButton
            fullWidth
            variant="secondary"
            loading={moving}
            leftIcon={<CalendarPlus className="w-4 h-4" />}
            onClick={() => handleSelectDay(daysCount + 1, true)}
          >
            {t('moveToNewDay')} ({t('dayLabel')} {daysCount + 1})
          </AppButton>
        </div>
      </div>
    </BottomSheet>
  );
};
