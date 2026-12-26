import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import L from 'leaflet';
import { ExternalLink, MapPin } from 'lucide-react';
import { db } from '../db/database';
import { useApp } from '../context/AppContext';
import type { Activity, Trip } from '../types/models';

interface MapPageProps {
  trip: Trip;
}

export const MapPage: React.FC<MapPageProps> = ({ trip }) => {
  const { t, formatMoney } = useApp();
  const [dayFilter, setDayFilter] = useState<number>(0); // 0 = all days
  const [selectedActivity, setSelectedActivity] = useState<Activity | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const activities =
    useLiveQuery(async () => {
      if (!trip.id) return [];
      return db.activities.where('tripId').equals(trip.id).sortBy('sortOrder');
    }, [trip.id]) ?? [];

  const mappedActivities = useMemo(() => {
    return activities
      .filter((a) => typeof a.lat === 'number' && typeof a.lng === 'number')
      .filter((a) => dayFilter === 0 || a.dayNumber === dayFilter)
      .sort((a, b) => a.dayNumber - b.dayNumber || a.sortOrder - b.sortOrder);
  }, [activities, dayFilter]);

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      zoomControl: false,
      attributionControl: false,
    }).setView([-8.65, 115.21], 11);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
    }).addTo(map);

    L.control.zoom({ position: 'topright' }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = layerGroupRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    if (mappedActivities.length === 0) {
      setSelectedActivity(null);
      return;
    }

    const latLngs: L.LatLngExpression[] = [];

    mappedActivities.forEach((act, idx) => {
      if (act.lat === undefined || act.lng === undefined) return;
      latLngs.push([act.lat, act.lng]);

      const icon = L.divIcon({
        className: 'custom-pin-icon',
        html: `<div style="width:28px;height:28px;border-radius:9999px;background:#0D9488;color:#FFFFFF;border:2.5px solid #FFFFFF;box-shadow:0 3px 8px rgba(0,0,0,0.28);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;">${idx + 1}</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      const marker = L.marker([act.lat, act.lng], { icon }).addTo(layer);
      marker.on('click', () => setSelectedActivity(act));
    });

    if (latLngs.length >= 2) {
      L.polyline(latLngs, {
        color: '#0D9488',
        weight: 3.5,
        dashArray: '7, 7',
        opacity: 0.85,
      }).addTo(layer);
    }

    const bounds = L.latLngBounds(latLngs);
    map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
    setSelectedActivity(mappedActivities[0]);
  }, [mappedActivities]);

  const daysArray = Array.from({ length: Math.max(1, trip.daysCount) }, (_, i) => i + 1);

  const openGoogleMaps = (act: Activity) => {
    const q =
      act.lat && act.lng
        ? `${act.lat},${act.lng}`
        : encodeURIComponent(`${act.title}, ${act.location}`);
    window.open(`https://www.google.com/maps/search/?api=1&query=${q}`, '_blank', 'noopener');
  };

  return (
    <div className="screen-animate px-4 pt-3.5 space-y-3.5">
      {/* Day Filter Chips */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setDayFilter(0)}
          className="px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 cursor-pointer transition"
          style={{
            background: dayFilter === 0 ? 'var(--app-primary)' : 'var(--app-surface)',
            color: dayFilter === 0 ? '#FFFFFF' : 'var(--app-text-2)',
            border: `1px solid ${dayFilter === 0 ? 'var(--app-primary)' : 'var(--app-border)'}`,
          }}
        >
          {t('allDays')}
        </button>
        {daysArray.map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setDayFilter(d)}
            className="px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer transition"
            style={{
              background: dayFilter === d ? 'var(--app-primary)' : 'var(--app-surface)',
              color: dayFilter === d ? '#FFFFFF' : 'var(--app-text-2)',
              border: `1px solid ${dayFilter === d ? 'var(--app-primary)' : 'var(--app-border)'}`,
            }}
          >
            {t('dayLabel')} {d}
          </button>
        ))}
      </div>

      {/* Leaflet Map Canvas */}
      <div
        className="relative rounded-2xl overflow-hidden border"
        style={{ height: '380px', borderColor: 'var(--app-border)', background: 'var(--app-surface-2)' }}
      >
        <div ref={mapContainerRef} className="w-full h-full" />
        <div
          className="absolute top-3 left-3 z-[400] px-2.5 py-1 rounded-xl text-[11px] font-semibold shadow-sm backdrop-blur-md pointer-events-none"
          style={{ background: 'rgba(255,255,255,0.92)', color: '#0F172A' }}
        >
          OpenStreetMap • {mappedActivities.length} Pin
        </div>
      </div>

      {/* Selected Pin Detail Card */}
      {selectedActivity ? (
        <div
          className="rounded-2xl p-4 border space-y-3"
          style={{
            background: 'var(--app-surface)',
            borderColor: 'var(--app-border)',
            boxShadow: 'var(--app-shadow)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[11px] font-bold" style={{ color: 'var(--app-primary)' }}>
                {t('dayLabel')} {selectedActivity.dayNumber} • {selectedActivity.time} •{' '}
                {selectedActivity.category}
              </span>
              <h4 className="text-sm font-bold mt-0.5 truncate">{selectedActivity.title}</h4>
              <p
                className="text-xs mt-0.5 flex items-center gap-1"
                style={{ color: 'var(--app-text-3)' }}
              >
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{selectedActivity.location}</span>
              </p>
            </div>
            <span className="text-xs font-bold tabular-nums shrink-0" style={{ color: 'var(--app-text-2)' }}>
              {selectedActivity.estimatedCost > 0 ? formatMoney(selectedActivity.estimatedCost) : '-'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => openGoogleMaps(selectedActivity)}
            className="w-full h-11 rounded-xl text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer"
            style={{ background: 'var(--app-primary)' }}
          >
            <span>{t('openInGoogleMaps')}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <div
          className="rounded-2xl p-5 border text-center space-y-1.5"
          style={{ background: 'var(--app-surface)', borderColor: 'var(--app-border)' }}
        >
          <p className="text-sm font-bold">{t('noPinsTitle')}</p>
          <p className="text-xs" style={{ color: 'var(--app-text-3)' }}>
            {t('noPinsDesc')}
          </p>
        </div>
      )}
    </div>
  );
};
