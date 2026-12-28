import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Car, MapPin, Navigation, Route } from 'lucide-react';
import { db } from '../db/database';
import { useApp } from '../context/AppContext';
import type { Activity, TabId, Trip } from '../types/models';
import {
  buildGoogleMapsDirectionsUrl,
  getCityCenterCoords,
  parseGoogleMapsInput,
  resolveGoogleMapsShortUrl,
} from '../utils/geoUtils';
import {
  fetchHybridDayRoute,
  formatLegMetric,
  getDayColor,
  summarizeAllDaysLegs,
  type RouteLegMetric,
} from '../utils/routeMetrics';
import { AppButton, EmptyState, Snackbar } from '../components/ui';
import { triggerHapticLight } from '../platform/safeArea';
import { optimizeDayRouteOrder, type RouteSlotPatch } from '../utils/routeOptimizer';
import { RouteStopList } from '../components/map/RouteStopList';

const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

interface MapPageProps {
  trip: Trip;
  onNavigateTab?: (tab: TabId) => void;
}

export const MapPage: React.FC<MapPageProps> = ({ trip, onNavigateTab }) => {
  const { t, lang, showToast } = useApp();
  const [dayFilter, setDayFilter] = useState<number>(0); // 0 = all days
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [routeUndoSnapshot, setRouteUndoSnapshot] = useState<{
    savedKm: number;
    snapshot: RouteSlotPatch[];
  } | null>(null);
  const [legMetrics, setLegMetrics] = useState<Map<string, RouteLegMetric>>(() => new Map());
  const [dayGeometries, setDayGeometries] = useState<Map<number, Array<[number, number]>>>(
    () => new Map()
  );

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const attemptedResolveRef = useRef<Set<number>>(new Set());

  const activitiesQuery = useLiveQuery(async () => {
    if (!trip.id) return [];
    return db.activities.where('tripId').equals(trip.id).sortBy('sortOrder');
  }, [trip.id]);

  // Auto-resolve any saved activities that have a Google Maps link but are missing pin coordinates
  useEffect(() => {
    const list = activitiesQuery ?? [];
    const pending = list.filter((act) => {
      if (act.id === undefined || !act.mapsUrl) return false;
      if (attemptedResolveRef.current.has(act.id)) return false;
      const hasCoords = typeof act.lat === 'number' && typeof act.lng === 'number';
      const isUsPlaceholder =
        hasCoords &&
        Math.abs((act.lat as number) - 37.0625) < 0.001 &&
        Math.abs((act.lng as number) - -95.677068) < 0.001;
      return !hasCoords || isUsPlaceholder;
    });
    if (pending.length === 0) return;

    let cancelled = false;
    const backfill = async () => {
      for (const act of pending) {
        if (cancelled || act.id === undefined || !act.mapsUrl) break;
        attemptedResolveRef.current.add(act.id);
        const parsed = parseGoogleMapsInput(act.mapsUrl);
        if (parsed?.coords) {
          await db.activities.update(act.id, {
            lat: parsed.coords.lat,
            lng: parsed.coords.lng,
          });
          continue;
        }
        if (parsed?.needsServerResolve && parsed.mapsUrl) {
          const resolved = await resolveGoogleMapsShortUrl(parsed.mapsUrl, trip.destination);
          if (!cancelled && resolved) {
            await db.activities.update(act.id, {
              lat: resolved.lat,
              lng: resolved.lng,
            });
          }
        }
      }
    };
    void backfill();
    return () => {
      cancelled = true;
    };
  }, [activitiesQuery, trip.destination]);

  const filteredActivities = useMemo(() => {
    const list = activitiesQuery ?? [];
    return list
      .filter((a) => dayFilter === 0 || a.dayNumber === dayFilter)
      .sort((a, b) => a.dayNumber - b.dayNumber || a.sortOrder - b.sortOrder);
  }, [activitiesQuery, dayFilter]);

  const pinnedActivities = useMemo(
    () =>
      filteredActivities.filter(
        (a) => typeof a.lat === 'number' && typeof a.lng === 'number'
      ),
    [filteredActivities]
  );

  const distinctDaysInView = useMemo(
    () => Array.from(new Set(filteredActivities.map((a) => a.dayNumber))).sort((a, b) => a - b),
    [filteredActivities]
  );

  const singleDayRouteUrl = useMemo(() => {
    if (distinctDaysInView.length !== 1) return null;
    return buildGoogleMapsDirectionsUrl(filteredActivities);
  }, [distinctDaysInView, filteredActivities]);

  // Fetch Hybrid OSRM road geometry + calibrated duration per day (never crossing day boundaries)
  useEffect(() => {
    let cancelled = false;

    const loadMetrics = async () => {
      const mergedLegs = new Map<string, RouteLegMetric>();
      const mergedGeom = new Map<number, Array<[number, number]>>();
      const byDay = new Map<number, Activity[]>();
      for (const act of filteredActivities) {
        const arr = byDay.get(act.dayNumber) ?? [];
        arr.push(act);
        byDay.set(act.dayNumber, arr);
      }

      const dayEntries = Array.from(byDay.entries());
      const dayResults = await Promise.all(
        dayEntries.map(async ([dayNum, stops]) => ({
          dayNum,
          data: await fetchHybridDayRoute(stops),
        }))
      );
      if (cancelled) return;

      for (const { dayNum, data } of dayResults) {
        data.legs.forEach((v, k) => mergedLegs.set(k, v));
        if (data.roadGeometry) mergedGeom.set(dayNum, data.roadGeometry);
      }
      setLegMetrics(mergedLegs);
      setDayGeometries(mergedGeom);
    };

    void loadMetrics();
    return () => {
      cancelled = true;
    };
  }, [filteredActivities]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const initialCenter = getCityCenterCoords(trip.destination);
    const map = L.map(mapContainerRef.current, {
      zoomControl: false,
      attributionControl: false,
    }).setView(initialCenter, 11);

    L.tileLayer(OSM_TILE_URL, { maxZoom: 19 }).addTo(map);
    L.control.zoom({ position: 'topright' }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      layerGroupRef.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Render separate color-coded numbered pins & polylines per day (zero cross-day lines)
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = layerGroupRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    if (pinnedActivities.length === 0) {
      const frame = requestAnimationFrame(() => {
        if (mapInstanceRef.current !== map) return;
        map.invalidateSize();
        map.setView(getCityCenterCoords(trip.destination), 11);
      });
      return () => cancelAnimationFrame(frame);
    }

    const allLatLngs: L.LatLngExpression[] = [];
    const byDay = new Map<number, Activity[]>();
    for (const act of filteredActivities) {
      const arr = byDay.get(act.dayNumber) ?? [];
      arr.push(act);
      byDay.set(act.dayNumber, arr);
    }

    byDay.forEach((dayActs, dayNum) => {
      const color = getDayColor(dayNum);
      const dayLatLngs: L.LatLngExpression[] = [];

      dayActs.forEach((act, idx) => {
        if (typeof act.lat !== 'number' || typeof act.lng !== 'number') return;
        const pt: L.LatLngExpression = [act.lat, act.lng];
        dayLatLngs.push(pt);
        allLatLngs.push(pt);

        const isDone = Boolean(act.completed);
        const pinBg = isDone ? '#16A34A' : color;
        const pinLabel = isDone ? '✓' : `${idx + 1}`;
        const pinOpacity = isDone ? '0.88' : '1';
        const icon = L.divIcon({
          className: 'custom-pin-icon',
          html: `<div style="width:28px;height:28px;border-radius:9999px;background:${pinBg};opacity:${pinOpacity};color:#FFFFFF;border:2.5px solid #FFFFFF;box-shadow:0 3px 8px rgba(0,0,0,0.28);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:${isDone ? '14px' : '12px'};">${pinLabel}</div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });

        const marker = L.marker(pt, { icon }).addTo(layer);
        marker.on('click', () => {
          if (act.id !== undefined) setSelectedId(act.id);
        });
      });

      const roadPath = dayGeometries.get(dayNum);
      if (roadPath && roadPath.length >= 2) {
        L.polyline(roadPath, {
          color,
          weight: 4,
          opacity: 0.9,
          lineJoin: 'round',
          lineCap: 'round',
        }).addTo(layer);
      } else if (dayLatLngs.length >= 2) {
        L.polyline(dayLatLngs, {
          color,
          weight: 3.5,
          dashArray: '6, 8',
          opacity: 0.85,
        }).addTo(layer);
      }
    });

    const frame = requestAnimationFrame(() => {
      if (mapInstanceRef.current !== map) return;
      map.invalidateSize();
      if (allLatLngs.length === 1) {
        map.setView(allLatLngs[0], 15);
      } else if (allLatLngs.length > 1) {
        const bounds = L.latLngBounds(allLatLngs);
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [pinnedActivities, filteredActivities, dayGeometries, trip.destination]);

  const handleSelectStop = (act: Activity) => {
    if (act.id !== undefined) setSelectedId(act.id);
    if (typeof act.lat === 'number' && typeof act.lng === 'number' && mapInstanceRef.current) {
      mapInstanceRef.current.panTo([act.lat, act.lng], { animate: true });
    }
  };

  const handleToggleComplete = async (act: Activity) => {
    if (act.id === undefined) return;
    await db.activities.update(act.id, { completed: !act.completed });
    triggerHapticLight();
  };

  const handleOptimizeSelectedDay = async () => {
    if (dayFilter === 0 || filteredActivities.length < 3) return;
    const result = optimizeDayRouteOrder(filteredActivities);
    if (!result.changed) {
      showToast(
        lang === 'id'
          ? `Rute Hari ${dayFilter} sudah paling efisien!`
          : `Day ${dayFilter} route is already optimal!`,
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
    const q =
      typeof act.lat === 'number' && typeof act.lng === 'number'
        ? `${act.lat},${act.lng}`
        : encodeURIComponent(`${act.title}, ${act.location}`);
    window.open(`https://www.google.com/maps/search/?api=1&query=${q}`, '_blank', 'noopener');
  };

  const daysArray = Array.from({ length: Math.max(1, trip.daysCount) }, (_, i) => i + 1);
  const pinnedDays = Array.from(new Set(pinnedActivities.map((a) => a.dayNumber))).sort(
    (a, b) => a - b
  );
  const routeSummary = useMemo(
    () => summarizeAllDaysLegs(filteredActivities, legMetrics),
    [filteredActivities, legMetrics]
  );

  return (
    <div className="screen-animate px-4 pt-3.5 space-y-3.5">
      {/* Day Filter Chips (auto-center on click) */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={(e) => {
            setDayFilter(0);
            e.currentTarget.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
          }}
          className="px-3.5 py-2 rounded-full text-xs font-bold shrink-0 cursor-pointer transition-colors focus-ring-visible"
          style={{
            background: dayFilter === 0 ? 'var(--brand-primary)' : 'var(--bg-surface)',
            color: dayFilter === 0 ? 'var(--brand-on-primary)' : 'var(--text-secondary)',
            border: `1px solid ${dayFilter === 0 ? 'var(--brand-primary)' : 'var(--border-subtle)'}`,
          }}
        >
          {t('allDays')}
        </button>
        {daysArray.map((d) => (
          <button
            key={d}
            type="button"
            onClick={(e) => {
              setDayFilter(d);
              e.currentTarget.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
            }}
            className="px-3.5 py-2 rounded-full text-xs font-semibold shrink-0 cursor-pointer transition-colors focus-ring-visible inline-flex items-center gap-1.5"
            style={{
              background: dayFilter === d ? getDayColor(d) : 'var(--bg-surface)',
              color: dayFilter === d ? '#FFFFFF' : 'var(--text-secondary)',
              border: `1px solid ${dayFilter === d ? getDayColor(d) : 'var(--border-subtle)'}`,
            }}
          >
            {dayFilter !== d && (
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ background: getDayColor(d) }}
              />
            )}
            <span>
              {t('dayLabel')} {d}
            </span>
          </button>
        ))}
      </div>

      {/* Free OpenStreetMap Canvas with Multi-Day Color-Coded Routes (isolated stacking context) */}
      <div
        className="relative isolate z-0 rounded-[var(--radius-lg)] overflow-hidden border"
        style={{
          height: pinnedActivities.length > 0 ? '280px' : '180px',
          borderColor: 'var(--border-subtle)',
          background: 'var(--bg-subtle)',
        }}
      >
        <div ref={mapContainerRef} className="w-full h-full" />
        <div
          className="absolute top-3 left-3 z-[400] px-2.5 py-1 rounded-[var(--radius-sm)] text-[11px] font-semibold border pointer-events-none"
          style={{
            background: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          {trip.destination} • {filteredActivities.length} {t('stopsLabel')}
        </div>

        {/* Multi-day color legend */}
        {dayFilter === 0 && pinnedDays.length > 1 && (
          <div
            className="absolute bottom-3 left-3 z-[400] px-2.5 py-1 rounded-[var(--radius-sm)] border flex items-center gap-2.5 text-[11px] font-semibold pointer-events-none"
            style={{
              background: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            {pinnedDays.map((d) => (
              <span key={d} className="inline-flex items-center gap-1">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ background: getDayColor(d) }}
                />
                <span>
                  {t('dayLabel')} {d}
                </span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Total Distance & Travel Time Summary (Per Day & Overall) */}
      {routeSummary.overall && (
        <div
          className="rounded-[var(--radius-lg)] p-3 border space-y-2"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className="w-8 h-8 rounded-[var(--radius-md)] flex items-center justify-center shrink-0"
                style={{
                  background: 'var(--brand-primary-soft)',
                  color: 'var(--brand-primary)',
                }}
              >
                <Car className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                  {dayFilter > 0
                    ? lang === 'id'
                      ? `Total Jarak ${t('dayLabel')} ${dayFilter}`
                      : `Day ${dayFilter} Total Distance`
                    : lang === 'id'
                      ? `Total Jarak (${routeSummary.perDay.size} hari)`
                      : `Total Distance (${routeSummary.perDay.size} days)`}
                </p>
                <p
                  className="text-sm font-bold tabular-nums-strict truncate"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {formatLegMetric(routeSummary.overall, lang)}
                </p>
              </div>
            </div>
            <span
              className="text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0"
              style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
            >
              {routeSummary.overall.source === 'osrm'
                ? lang === 'id'
                  ? 'Rute jalan'
                  : 'Road route'
                : lang === 'id'
                  ? 'Estimasi'
                  : 'Estimate'}
            </span>
          </div>

          {dayFilter === 0 && routeSummary.perDay.size > 1 && (
            <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              {Array.from(routeSummary.perDay.entries())
                .sort(([a], [b]) => a - b)
                .map(([dayNum, metric]) => (
                  <button
                    key={dayNum}
                    type="button"
                    onClick={() => setDayFilter(dayNum)}
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[var(--radius-sm)] text-[11px] font-semibold tabular-nums-strict cursor-pointer hover:opacity-80"
                    style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ background: getDayColor(dayNum) }}
                    />
                    <span>
                      {t('dayLabel')} {dayNum}:
                    </span>
                    <span style={{ color: 'var(--text-primary)' }}>
                      {metric.distanceKm.toFixed(1).replace('.', lang === 'id' ? ',' : '.')} km
                    </span>
                  </button>
                ))}
            </div>
          )}
        </div>
      )}

      {/* Single-Day Route Actions (Optimize + Open Google Maps) */}
      {(singleDayRouteUrl || (dayFilter > 0 && filteredActivities.length >= 3)) && (
        <div className="flex gap-2">
          {dayFilter > 0 && filteredActivities.length >= 3 && (
            <AppButton
              variant="secondary"
              className="shrink-0"
              leftIcon={<Route className="w-4 h-4" />}
              onClick={() => void handleOptimizeSelectedDay()}
            >
              {lang === 'id' ? 'Optimalkan' : 'Optimize'}
            </AppButton>
          )}
          {singleDayRouteUrl && (
            <AppButton
              fullWidth
              leftIcon={<Navigation className="w-4 h-4" />}
              onClick={() => window.open(singleDayRouteUrl, '_blank', 'noopener')}
            >
              {t('openFullRoute')}
            </AppButton>
          )}
        </div>
      )}

      {/* Numbered Route Stop List OR Empty State */}
      {filteredActivities.length > 0 ? (
        <RouteStopList
          stops={filteredActivities}
          tripStartDate={trip.startDate}
          selectedId={selectedId}
          legMetrics={legMetrics}
          dayTotals={routeSummary.perDay}
          showDayHeaders={dayFilter === 0 && distinctDaysInView.length > 1}
          onSelectStop={handleSelectStop}
          onToggleComplete={handleToggleComplete}
          onOpenMaps={openGoogleMaps}
        />
      ) : (
        <EmptyState
          icon={<MapPin className="w-7 h-7" />}
          title={t('noPinsTitle')}
          description={t('noPinsDesc')}
          actionLabel={onNavigateTab ? t('editInTimeline') : undefined}
          onAction={onNavigateTab ? () => onNavigateTab('timeline') : undefined}
        />
      )}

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
    </div>
  );
};

export default MapPage;
