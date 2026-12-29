import React, { useState } from 'react';
import {
  ClipboardPaste,
  ExternalLink,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { searchPlacesOnline, type PlaceCandidate } from '../../utils/placeSearch';
import { AppButton, SegmentedControl } from '../ui';

interface MapsPinFieldProps {
  searchQuery: string;
  destination: string;
  hasCustomQuery: boolean;
  mapsUrlInput: string;
  coords: { lat: number; lng: number } | null;
  pinStaleWarning?: boolean;
  resolvingLink: boolean;
  resolveFailed: boolean;
  onSelectPlace: (place: PlaceCandidate) => void;
  onChangeUrl: (raw: string) => void;
  onClearAll: () => void;
  onPasteClipboard: () => void;
  onOpenGoogleMaps: () => void;
  onRetryResolve: () => void;
}

export const MapsPinField: React.FC<MapsPinFieldProps> = ({
  searchQuery,
  destination,
  hasCustomQuery,
  mapsUrlInput,
  coords,
  pinStaleWarning = false,
  resolvingLink,
  resolveFailed,
  onSelectPlace,
  onChangeUrl,
  onClearAll,
  onPasteClipboard,
  onOpenGoogleMaps,
  onRetryResolve,
}) => {
  const { t, lang } = useApp();
  const hasCoords = Boolean(coords);
  const [mode, setMode] = useState<'auto' | 'manual'>('auto');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<PlaceCandidate[]>([]);
  const [searchNotice, setSearchNotice] = useState<string | null>(null);

  const handleAutoSearch = async () => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchNotice(
        lang === 'id'
          ? 'Isi nama lokasi dulu di atas.'
          : 'Enter a location name above first.'
      );
      return;
    }

    setSearching(true);
    setSearchNotice(null);
    setResults([]);
    try {
      const res = await searchPlacesOnline(q, destination);
      if (res.offline) {
        setSearchNotice(
          lang === 'id'
            ? 'Sedang offline — gunakan tab Tempel Link.'
            : 'Offline — switch to Paste Link tab.'
        );
        return;
      }
      if (res.places.length === 0) {
        setSearchNotice(
          lang === 'id'
            ? 'Tidak ditemukan. Coba kata kunci lain atau pakai tab Tempel Link.'
            : 'Not found. Try another keyword or use Paste Link.'
        );
        return;
      }
      setResults(res.places);
    } finally {
      setSearching(false);
    }
  };

  const handlePickPlace = (place: PlaceCandidate) => {
    onSelectPlace(place);
    setResults([]);
    setSearchNotice(null);
  };

  const searchBtnLabel = hasCustomQuery
    ? lang === 'id'
      ? `Cari "${searchQuery}"`
      : `Search "${searchQuery}"`
    : lang === 'id'
      ? 'Cari Lokasi'
      : 'Search Place';

  return (
    <section
      aria-labelledby="maps-pin-section-title"
      className="rounded-[var(--radius-lg)] p-3.5 space-y-3"
      style={{
        background: 'var(--bg-canvas)',
        border: '1px solid var(--border-subtle)',
      }}
    >
      {/* Clean Header: Title + Status Pill / Clear */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <h3
            id="maps-pin-section-title"
            className="text-xs font-semibold truncate"
            style={{ color: 'var(--text-primary)' }}
          >
            {t('mapsPinTitle')}
          </h3>
          <span className="text-[11px] shrink-0" style={{ color: 'var(--text-muted)' }}>
            ({t('mapsPinOptional')})
          </span>
        </div>

        {searching || resolvingLink ? (
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0"
            style={{
              background: 'var(--brand-primary-soft)',
              color: 'var(--brand-primary)',
            }}
          >
            <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
            <span>{t('mapsPinBadgeLoading')}</span>
          </span>
        ) : hasCoords ? (
          <div className="flex items-center gap-2 shrink-0">
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold"
              style={{
                background: 'var(--status-success-soft)',
                color: 'var(--status-success)',
              }}
            >
              <MapPin className="w-3 h-3" aria-hidden="true" />
              <span>{t('mapsPinBadgeActive')}</span>
            </span>
            <button
              type="button"
              onClick={onClearAll}
              className="text-[11px] font-semibold cursor-pointer hover:opacity-80 focus-ring-visible rounded"
              style={{ color: 'var(--text-muted)' }}
            >
              {t('clearPin')}
            </button>
          </div>
        ) : null}
      </div>

      {/* Transparent Pin Coordinate Preview + Stale Warning */}
      {coords && (
        <div
          className="rounded-[var(--radius-sm)] px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
          style={{
            background: pinStaleWarning ? 'var(--status-warning-soft)' : 'var(--bg-surface)',
            border: `1px solid ${pinStaleWarning ? 'var(--status-warning)' : 'var(--border-subtle)'}`,
          }}
        >
          <span
            className="truncate tabular-nums-strict"
            style={{ color: pinStaleWarning ? 'var(--status-warning)' : 'var(--text-secondary)' }}
          >
            {pinStaleWarning
              ? lang === 'id'
                ? 'Lokasi diubah — perbarui pin agar peta akurat'
                : 'Location changed — update pin for accuracy'
              : `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`}
          </span>
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${coords.lat},${coords.lng}`}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold inline-flex items-center gap-0.5 shrink-0 hover:opacity-80"
            style={{ color: 'var(--brand-primary)' }}
          >
            <span>{lang === 'id' ? 'Cek pin' : 'Check pin'}</span>
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
          </a>
        </div>
      )}

      {/* 2-Mode Switcher: Auto Search vs Manual Paste Link */}
      <SegmentedControl
        value={mode}
        onChange={setMode}
        options={[
          {
            value: 'auto',
            label: lang === 'id' ? 'Cari Otomatis' : 'Auto Search',
          },
          {
            value: 'manual',
            label: lang === 'id' ? 'Tempel Link' : 'Paste Link',
          },
        ]}
      />

      {/* MODE 1: AUTO SEARCH */}
      {mode === 'auto' ? (
        <div className="space-y-2.5">
          <AppButton
            fullWidth
            variant="secondary"
            loading={searching}
            leftIcon={<Search className="w-4 h-4" />}
            onClick={() => void handleAutoSearch()}
            style={{
              background: 'var(--brand-primary-soft)',
              color: 'var(--brand-primary)',
              borderColor: 'var(--brand-primary)',
            }}
          >
            {searchBtnLabel}
          </AppButton>

          {results.length > 0 && (
            <div className="space-y-1.5">
              {results.map((place, idx) => (
                <button
                  key={`${place.lat}-${place.lng}-${idx}`}
                  type="button"
                  onClick={() => handlePickPlace(place)}
                  className="w-full p-2.5 rounded-[var(--radius-md)] border text-left flex items-center justify-between gap-2 cursor-pointer transition-all active:scale-[0.99] focus-ring-visible"
                  style={{
                    background: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                      {place.name}
                    </p>
                    <p className="text-[11px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {place.address}
                    </p>
                  </div>
                  <span
                    className="text-[10px] font-semibold px-1.5 py-0.5 rounded-[var(--radius-sm)] shrink-0"
                    style={{
                      background:
                        place.source === 'google_maps'
                          ? 'var(--brand-primary-soft)'
                          : 'var(--bg-subtle)',
                      color:
                        place.source === 'google_maps'
                          ? 'var(--brand-primary)'
                          : 'var(--text-secondary)',
                    }}
                  >
                    {place.source === 'google_maps' ? 'Maps' : 'OSM'}
                  </span>
                </button>
              ))}
            </div>
          )}

          {searchNotice && (
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span style={{ color: 'var(--status-warning)' }}>{searchNotice}</span>
              <button
                type="button"
                onClick={() => setMode('manual')}
                className="font-semibold shrink-0 cursor-pointer hover:opacity-80"
                style={{ color: 'var(--brand-primary)' }}
              >
                {lang === 'id' ? 'Tempel Link →' : 'Paste Link →'}
              </button>
            </div>
          )}
        </div>
      ) : (
        /* MODE 2: MANUAL GOOGLE MAPS LINK */
        <div className="space-y-2.5">
          <AppButton
            fullWidth
            variant="secondary"
            rightIcon={<ExternalLink className="w-3.5 h-3.5" />}
            onClick={onOpenGoogleMaps}
            style={{
              background: 'var(--brand-primary-soft)',
              color: 'var(--brand-primary)',
              borderColor: 'var(--brand-primary)',
            }}
          >
            {hasCustomQuery
              ? lang === 'id'
                ? `Cari "${searchQuery}" di Google Maps`
                : `Search "${searchQuery}" in Google Maps`
              : lang === 'id'
                ? 'Buka Google Maps'
                : 'Open Google Maps'}
          </AppButton>

          <p className="text-[11px] leading-snug" style={{ color: 'var(--text-muted)' }}>
            {lang === 'id'
              ? 'Pilih tempat di Google Maps → ketuk Bagikan → Salin link, lalu tempel di bawah:'
              : 'Pick place in Google Maps → tap Share → Copy link, then paste below:'}
          </p>

          <div className="flex gap-2">
            <div className="relative flex-1 min-w-0">
              <input
                id="act-maps-url"
                type="url"
                className={`field-input ${mapsUrlInput ? '!pr-9' : ''}`}
                value={mapsUrlInput}
                onChange={(e) => onChangeUrl(e.target.value)}
                placeholder={t('mapsLinkPlaceholder')}
              />
              {mapsUrlInput && (
                <button
                  type="button"
                  onClick={onClearAll}
                  aria-label={t('clearPin')}
                  className="w-7 h-7 rounded-full flex items-center justify-center absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer hover:opacity-80 focus-ring-visible"
                  style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <AppButton
              variant="secondary"
              onClick={onPasteClipboard}
              className="shrink-0 !px-3.5"
              leftIcon={<ClipboardPaste className="w-3.5 h-3.5" />}
            >
              {t('pasteLink')}
            </AppButton>
          </div>

          {resolveFailed && !resolvingLink && (
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span style={{ color: 'var(--status-warning)' }}>{t('mapsResolveFailedHint')}</span>
              <button
                type="button"
                onClick={onRetryResolve}
                className="inline-flex items-center gap-1 font-semibold shrink-0 cursor-pointer hover:opacity-80"
                style={{ color: 'var(--brand-primary)' }}
              >
                <RefreshCw className="w-3 h-3" />
                <span>{t('retryBtn')}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
