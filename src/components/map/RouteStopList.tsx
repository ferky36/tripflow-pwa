import React from 'react';
import { Car, ExternalLink, Link2, MapPin, Navigation } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { Activity } from '../../types/models';
import { buildGoogleMapsDirectionsUrl } from '../../utils/geoUtils';
import {
  formatLegMetric,
  getDayColor,
  makeLegKey,
  type RouteLegMetric,
} from '../../utils/routeMetrics';

interface RouteStopListProps {
  stops: Activity[];
  selectedId: number | null;
  legMetrics: Map<string, RouteLegMetric>;
  showDayHeaders: boolean;
  onSelectStop: (act: Activity) => void;
  onOpenMaps: (act: Activity) => void;
}

export const RouteStopList: React.FC<RouteStopListProps> = ({
  stops,
  selectedId,
  legMetrics,
  showDayHeaders,
  onSelectStop,
  onOpenMaps,
}) => {
  const { t, lang } = useApp();

  // Group stops by dayNumber preserving chronological order
  const dayGroups: Array<{ dayNumber: number; items: Activity[] }> = [];
  for (const act of stops) {
    const last = dayGroups[dayGroups.length - 1];
    if (last && last.dayNumber === act.dayNumber) {
      last.items.push(act);
    } else {
      dayGroups.push({ dayNumber: act.dayNumber, items: [act] });
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between px-0.5">
        <h4
          className="text-xs font-bold uppercase tracking-wider"
          style={{ color: 'var(--text-muted)' }}
        >
          {t('routeStops')}
        </h4>
        <span
          className="text-xs font-semibold tabular-nums-strict"
          style={{ color: 'var(--text-muted)' }}
        >
          {stops.length} {t('stopsLabel')}
        </span>
      </div>

      {dayGroups.map((group) => {
        const dayColor = getDayColor(group.dayNumber);
        const dayRouteUrl = buildGoogleMapsDirectionsUrl(group.items);

        return (
          <div key={group.dayNumber} className="space-y-2">
            {showDayHeaders && (
              <div className="flex items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ background: dayColor }}
                  />
                  <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                    {t('dayLabel')} {group.dayNumber}
                  </span>
                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    ({group.items.length} {t('stopsLabel')})
                  </span>
                </div>
                {dayRouteUrl && (
                  <button
                    type="button"
                    onClick={() => window.open(dayRouteUrl, '_blank', 'noopener')}
                    className="text-[11px] font-semibold inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] cursor-pointer hover:opacity-80"
                    style={{ background: 'var(--bg-subtle)', color: dayColor }}
                  >
                    <Navigation className="w-3 h-3" />
                    <span>
                      {t('dayRouteBtn')} {group.dayNumber}
                    </span>
                  </button>
                )}
              </div>
            )}

            <div className="space-y-2">
              {group.items.map((act, idx) => {
                const isSelected = selectedId !== null && act.id === selectedId;
                const isLast = idx === group.items.length - 1;
                const hasPin = typeof act.lat === 'number' && typeof act.lng === 'number';
                const nextAct = !isLast ? group.items[idx + 1] : undefined;
                const leg = nextAct ? legMetrics.get(makeLegKey(act.id, nextAct.id)) : undefined;

                return (
                  <div key={act.id ?? idx} className="space-y-2">
                    <div className="relative flex gap-3">
                      {/* Stepper Node */}
                      <div className="flex flex-col items-center shrink-0 pt-3">
                        <span
                          className="w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center tabular-nums-strict shrink-0 text-white"
                          style={{ background: dayColor }}
                        >
                          {idx + 1}
                        </span>
                        {!isLast && (
                          <span
                            className="w-px flex-1 mt-1 border-l border-dashed"
                            style={{ borderColor: 'var(--border-strong)' }}
                          />
                        )}
                      </div>

                      {/* Stop Card */}
                      <div
                        onClick={() => onSelectStop(act)}
                        className="flex-1 min-w-0 rounded-[var(--radius-lg)] p-3 border cursor-pointer transition-colors"
                        style={{
                          background: 'var(--bg-surface)',
                          borderColor: isSelected ? dayColor : 'var(--border-subtle)',
                          boxShadow: isSelected ? 'var(--shadow-sm)' : 'none',
                        }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className="text-[11px] font-bold tabular-nums-strict"
                                style={{ color: dayColor }}
                              >
                                {act.time}
                              </span>
                              {act.mapsUrl && (
                                <span
                                  className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-[var(--radius-sm)]"
                                  style={{
                                    background: 'var(--status-info-soft)',
                                    color: 'var(--status-info)',
                                  }}
                                >
                                  <Link2 className="w-2.5 h-2.5" />
                                  Maps
                                </span>
                              )}
                              {hasPin && (
                                <span
                                  className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-[var(--radius-sm)]"
                                  style={{
                                    background: 'var(--status-success-soft)',
                                    color: 'var(--status-success)',
                                  }}
                                >
                                  Pin
                                </span>
                              )}
                            </div>
                            <p
                              className="text-sm font-semibold truncate mt-0.5"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {act.title}
                            </p>
                            <p
                              className="text-xs truncate mt-0.5 flex items-center gap-1"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span className="truncate">{act.location}</span>
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenMaps(act);
                            }}
                            aria-label={t('openInGoogleMaps')}
                            className="h-9 px-2.5 rounded-[var(--radius-sm)] text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-opacity hover:opacity-80 focus-ring-visible"
                            style={{
                              background: 'var(--bg-subtle)',
                              color: 'var(--brand-primary)',
                            }}
                          >
                            <span>Maps</span>
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Same-day travel distance & duration pill */}
                    {leg && (
                      <div className="pl-9">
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
          </div>
        );
      })}
    </div>
  );
};
