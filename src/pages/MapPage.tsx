import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Car, ExternalLink, MapPin, Maximize2, Minimize2, Navigation, Route, X } from 'lucide-react';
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

export interface MapFocusTarget {
  dayNumber: number;
  activityId?: number;
  seq: number;
}

interface MapPageProps {
  trip: Trip;
  focusTarget?: MapFocusTarget | null;
  onNavigateTab?: (tab: TabId) => void;
}

export const MapPage: React.FC<MapPageProps> = ({ trip, focusTarget, onNavigateTab }) => {
  const { t, lang, showToast } = useApp();
  const [dayFilter, setDayFilter] = useState<number>(() => focusTarget?.dayNumber ?? 0); // 0 = all days
  const [selectedId, setSelectedId] = useState<number | null>(() => focusTarget?.activityId ?? null);
  const appliedFocusSeqRef = useRef<number>(focusTarget?.seq ?? 0);
  const pendingCenterActivityIdRef = useRef<number | null>(focusTarget?.activityId ?? null);
  const [mapExpanded, setMapExpanded] = useState(false);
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
  const markersRef = useRef<
    Map<number, { marker: L.Marker; pinBg: string; pinLabel: string; isDone: boolean }>
  >(new Map());
  const attemptedResolveRef = useRef<Set<number>>(new Set());

  const createPinIcon = (pinBg: string, pinLabel: string, isDone: boolean, isActive: boolean) => {
    const size = isActive ? 36 : 28;
    const half = size / 2;
    const opacity = isActive ? '1' : isDone ? '0.85' : '1';
    const fontSize = isActive ? (isDone ? '16px' : '14px') : isDone ? '14px' : '12px';
    const shadow = isActive
      ? `0 0 0 6px ${pinBg}44, 0 4px 12px rgba(0,0,0,0.38)`
      : '0 3px 8px rgba(0,0,0,0.28)';
    return L.divIcon({
      className: 'custom-pin-icon',
      html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${pinBg};opacity:${opacity};color:#FFFFFF;border:${isActive ? '3px' : '2.5px'} solid #FFFFFF;box-shadow:${shadow};display:flex;align-items:center;justify-content:center;font-weight:800;font-size:${fontSize};transition:all 150ms ease;">${pinLabel}</div>`,
      iconSize: [size, size],
      iconAnchor: [half, half],
    });
  };

  // Apply external focus target (e.g. when tapping "Open Route" on Active Trip Hero)
  useEffect(() => {
    if (!focusTarget || focusTarget.seq === appliedFocusSeqRef.current) return;
    appliedFocusSeqRef.current = focusTarget.seq;
    setDayFilter(focusTarget.dayNumber);
    setSelectedId(focusTarget.activityId ?? null);
    pendingCenterActivityIdRef.current = focusTarget.activityId ?? null;
  }, [focusTarget]);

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

  const selectedActivity = useMemo(
    () => (selectedId !== null ? filteredActivities.find((a) => a.id === selectedId) ?? null : null),
    [filteredActivities, selectedId]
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

  // Keep Leaflet tiles & center crisp whenever map container resizes (expand/collapse or orientation change)
  useEffect(() => {
    const el = mapContainerRef.current;
    const map = mapInstanceRef.current;
    if (!el || !map) return;

    const handleResize = () => {
      if (mapInstanceRef.current === map) {
        map.invalidateSize({ pan: false });
      }
    };

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(handleResize);
      ro.observe(el);
      return () => ro.disconnect();
    }
    const timer = window.setTimeout(handleResize, 220);
    return () => window.clearTimeout(timer);
  }, [mapExpanded]);

  // Render separate color-coded numbered pins & polylines per day (zero cross-day lines)
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = layerGroupRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    markersRef.current.clear();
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
        const icon = createPinIcon(pinBg, pinLabel, isDone, false);

        const marker = L.marker(pt, { icon }).addTo(layer);
        marker.on('click', () => {
          if (act.id !== undefined) setSelectedId(act.id);
        });
        if (act.id !== undefined) {
          markersRef.current.set(act.id, { marker, pinBg, pinLabel, isDone });
        }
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

      const focusActId = pendingCenterActivityIdRef.current;
      if (focusActId !== null) {
        const targetAct = filteredActivities.find(
          (a) => a.id === focusActId && typeof a.lat === 'number' && typeof a.lng === 'number'
        );
        if (targetAct && typeof targetAct.lat === 'number' && typeof targetAct.lng === 'number') {
          pendingCenterActivityIdRef.current = null;
          map.setView([targetAct.lat, targetAct.lng], 15);
          return;
        }
      }

      if (allLatLngs.length === 1) {
        map.setView(allLatLngs[0], 15);
      } else if (allLatLngs.length > 1) {
        const bounds = L.latLngBounds(allLatLngs);
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [pinnedActivities, filteredActivities, dayGeometries, trip.destination]);

  // Highlight active pin smoothly in-place without triggering fitBounds reset
  useEffect(() => {
    markersRef.current.forEach(({ marker, pinBg, pinLabel, isDone }, id) => {
      const isActive = selectedId !== null && id === selectedId;
      marker.setIcon(createPinIcon(pinBg, pinLabel, isDone, isActive));
      marker.setZIndexOffset(isActive ? 1000 : 0);
    });
  }, [selectedId, pinnedActivities]);

  const handleSelectStop = (act: Activity) => {
    if (act.id !== undefined) setSelectedId(act.id);
    if (typeof act.lat === 'number' && typeof act.lng === 'number' && mapInstanceRef.current) {
      mapInstanceRef.current.flyTo([act.lat, act.lng], Math.max(mapInstanceRef.current.getZoom(), 15), {
        duration: 0.45,
      });
      triggerHapticLight();
    } else {
      showToast(
        lang === 'id'
          ? 'Stop ini belum punya pin peta — tempel link Google Maps di Timeline'
          : 'This stop has no map pin yet — paste a Google Maps link in Timeline',
        'info'
      );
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
    <div className="screen-animate flex-1 min-h-0 flex flex-col overflow-hidden px-4 pt-2.5">
      {/* Fixed Top Pane: Day Filter Chips + Always-Visible Map Canvas */}
      <div
        className="shrink-0 space-y-2.5 pb-2.5 border-b"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        {/* Day Filter Chips (auto-center on click) */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={(e) => {
              setDayFilter(0);
              e.currentTarget.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
            }}
            className="px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 cursor-pointer transition-colors focus-ring-visible"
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
              className="px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer transition-colors focus-ring-visible inline-flex items-center gap-1.5"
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

        {/* Always-Visible OpenStreetMap Canvas (responsive height safe for expand on all screen sizes) */}
        <div
          className="relative isolate z-0 rounded-[var(--radius-lg)] overflow-hidden border transition-[height] duration-200"
          style={{
            height:
              pinnedActivities.length > 0
                ? mapExpanded
                  ? 'clamp(250px, 46dvh, 360px)'
                  : 'clamp(175px, 28dvh, 225px)'
                : '145px',
            borderColor: 'var(--border-subtle)',
            background: 'var(--bg-subtle)',
            boxShadow: 'var(--shadow-md)',
          }}
        >
          <div ref={mapContainerRef} className="w-full h-full" />
          <div
            className="absolute top-2.5 left-2.5 z-[400] px-2.5 py-1 rounded-[var(--radius-sm)] text-[11px] font-semibold border pointer-events-none"
            style={{
              background: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            {trip.destination} • {filteredActivities.length} {t('stopsLabel')}
          </div>

          {/* Expand / Collapse map height button */}
          {pinnedActivities.length > 0 && (
            <button
              type="button"
              onClick={() => setMapExpanded((v) => !v)}
              aria-label={mapExpanded ? 'Perkecil peta' : 'Perbesar peta'}
              className="absolute bottom-2.5 right-2.5 z-[400] w-8 h-8 rounded-[var(--radius-sm)] border flex items-center justify-center cursor-pointer transition-opacity hover:opacity-90"
              style={{
                background: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
                boxShadow: 'var(--shadow-sm)',
              }}
            >
              {mapExpanded ? (
                <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          )}

          {/* Active Selected Stop Overlay Banner (or Multi-day color legend) */}
          {selectedActivity ? (
            <div
              className="absolute bottom-2.5 left-2.5 right-12 z-[400] px-2.5 py-1.5 rounded-[var(--radius-md)] border flex items-center justify-between gap-2"
              style={{
                background: 'var(--bg-surface)',
                borderColor: getDayColor(selectedActivity.dayNumber),
                boxShadow: 'var(--shadow-md)',
              }}
            >
              <div className="min-w-0 flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{
                    background: selectedActivity.completed
                      ? 'var(--status-success)'
                      : getDayColor(selectedActivity.dayNumber),
                  }}
                />
                <div className="min-w-0">
                  <p
                    className="text-xs font-bold truncate leading-tight"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {selectedActivity.time} • {selectedActivity.title}
                  </p>
                  <p
                    className="text-[10px] truncate leading-tight mt-0.5"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {selectedActivity.location}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => openGoogleMaps(selectedActivity)}
                  className="px-2 py-1 rounded-[var(--radius-sm)] text-[10px] font-bold inline-flex items-center gap-0.5 cursor-pointer"
                  style={{
                    background: 'var(--brand-primary-soft)',
                    color: 'var(--brand-primary)',
                  }}
                >
                  <span>Maps</span>
                  <ExternalLink className="w-2.5 h-2.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  aria-label="Tutup info stop"
                  className="w-6 h-6 rounded-[var(--radius-sm)] flex items-center justify-center cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : dayFilter === 0 && pinnedDays.length > 1 ? (
            <div
              className="absolute bottom-2.5 left-2.5 z-[400] px-2.5 py-1 rounded-[var(--radius-sm)] border flex items-center gap-2.5 text-[11px] font-semibold pointer-events-none"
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
          ) : null}
        </div>
      </div>

      {/* Independently Scrollable Bottom Pane: Distance Summary + Actions + Route Stops */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-3 pt-2.5 pb-6 -mx-4 px-4">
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
          <div className="flex items-center gap-2 min-w-0">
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
                className="flex-1 min-w-0"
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
      </div>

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
