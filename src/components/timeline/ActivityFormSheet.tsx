import React, { useEffect, useRef, useState } from 'react';
import { Camera, Loader2, RefreshCw, Trash2, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { Activity, ActivityCategory } from '../../types/models';
import { parseGoogleMapsInput, resolveGoogleMapsShortUrl } from '../../utils/geoUtils';
import {
  compressCoverPhotoToDataUrl,
  fetchPlacePhotoUrl,
  getCachedPlacePhoto,
  isPhotoDisabled,
  isValidDisplayPhotoUrl,
  PHOTO_DISABLED_SENTINEL,
  pickPhotoQuery,
} from '../../utils/placePhoto';
import { BottomSheet } from '../BottomSheet';
import { AppButton, CurrencyInput, FormField } from '../ui';
import { MapsPinField } from './MapsPinField';

const CATEGORIES: ActivityCategory[] = ['Wisata', 'Kuliner', 'Transport', 'Hotel', 'Belanja', 'Lainnya'];

export interface ActivitySubmitPayload {
  title: string;
  time: string;
  category: ActivityCategory;
  location: string;
  mapsUrl?: string;
  photoUrl?: string;
  estimatedCost: number;
  notes: string;
  lat?: number;
  lng?: number;
}

interface ActivityFormSheetProps {
  open: boolean;
  editingActivity: Activity | null;
  destination: string;
  onClose: () => void;
  onSave: (payload: ActivitySubmitPayload) => Promise<void>;
  onDelete?: (activity: Activity) => void;
}

export const ActivityFormSheet: React.FC<ActivityFormSheetProps> = ({
  open,
  editingActivity,
  destination,
  onClose,
  onSave,
  onDelete,
}) => {
  const { t, lang, showToast } = useApp();
  const [title, setTitle] = useState(editingActivity?.title ?? '');
  const [time, setTime] = useState(editingActivity?.time ?? '10:00');
  const [category, setCategory] = useState<ActivityCategory>(editingActivity?.category ?? 'Wisata');
  const [location, setLocation] = useState(editingActivity?.location ?? '');
  const [mapsUrlInput, setMapsUrlInput] = useState(editingActivity?.mapsUrl ?? '');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(() =>
    typeof editingActivity?.lat === 'number' && typeof editingActivity?.lng === 'number'
      ? { lat: editingActivity.lat, lng: editingActivity.lng }
      : null
  );
  const [pinUpdatedInSession, setPinUpdatedInSession] = useState(false);
  const [cost, setCost] = useState(
    editingActivity?.estimatedCost ? String(editingActivity.estimatedCost) : ''
  );
  const [notes, setNotes] = useState(editingActivity?.notes ?? '');
  const [photoCleared, setPhotoCleared] = useState(() =>
    isPhotoDisabled(editingActivity?.photoUrl)
  );
  const [photoUrl, setPhotoUrl] = useState(() =>
    isValidDisplayPhotoUrl(editingActivity?.photoUrl) ? editingActivity?.photoUrl ?? '' : ''
  );
  const [autoPhotoUrl, setAutoPhotoUrl] = useState<string | null>(() => {
    if (isPhotoDisabled(editingActivity?.photoUrl)) return null;
    if (isValidDisplayPhotoUrl(editingActivity?.photoUrl)) return null;
    const q = pickPhotoQuery(editingActivity?.title, editingActivity?.location);
    return q ? getCachedPlacePhoto(q, destination, editingActivity?.mapsUrl) ?? null : null;
  });
  const [fetchingPhoto, setFetchingPhoto] = useState(false);
  const [loadedHeroUrl, setLoadedHeroUrl] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [resolvingLink, setResolvingLink] = useState(false);
  const [resolveFailed, setResolveFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const resolveSeqRef = useRef(0);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  /**
   * Event-driven photo lookup: called ONLY when the user selects a search result,
   * pastes a Google Maps link, or explicitly taps "Cari Foto" (0 hits while typing).
   */
  const triggerPhotoLookup = async (
    queryText: string,
    targetMapsUrl?: string,
    forceRefresh = false
  ) => {
    if ((photoUrl || photoCleared) && !forceRefresh) return;
    const cleanQ = queryText.trim();
    if (cleanQ.length < 2 && !targetMapsUrl) return;

    setFetchingPhoto(true);
    try {
      const url = await fetchPlacePhotoUrl(cleanQ, destination, targetMapsUrl, forceRefresh);
      if (url) {
        setPhotoCleared(false);
        setAutoPhotoUrl(url);
        setHeroImgFailed(false);
      } else if (forceRefresh) {
        showToast(
          lang === 'id' ? 'Foto otomatis tidak ditemukan untuk lokasi ini' : 'No auto photo found for this place',
          'info'
        );
      }
    } finally {
      setFetchingPhoto(false);
    }
  };

  const effectiveHeroPhoto =
    !photoCleared && !heroImgFailed ? photoUrl || autoPhotoUrl || null : null;
  const isHeroLoaded = Boolean(
    effectiveHeroPhoto &&
      (effectiveHeroPhoto.startsWith('data:') || loadedHeroUrl === effectiveHeroPhoto)
  );

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressCoverPhotoToDataUrl(file);
      setPhotoCleared(false);
      setPhotoUrl(dataUrl);
      setHeroImgFailed(false);
    } catch {
      showToast(lang === 'id' ? 'Gagal memuat foto' : 'Failed to load photo', 'warning');
    }
  };

  const applyMapsLink = async (raw: string, silent = false): Promise<{ lat: number; lng: number } | null> => {
    setMapsUrlInput(raw);
    setResolveFailed(false);
    const parsed = parseGoogleMapsInput(raw);
    if (!parsed) {
      resolveSeqRef.current += 1;
      setResolvingLink(false);
      setCoords(null);
      return null;
    }
    if (parsed.mapsUrl) setMapsUrlInput(parsed.mapsUrl);
    if (parsed.placeName && !location.trim()) setLocation(parsed.placeName);
    if (parsed.placeName && !title.trim()) setTitle(parsed.placeName);

    if (parsed.coords) {
      resolveSeqRef.current += 1;
      setResolvingLink(false);
      setCoords(parsed.coords);
      setPinUpdatedInSession(true);
      if (!silent) {
        void triggerPhotoLookup(location.trim() || parsed.placeName || '', parsed.mapsUrl);
      }
      return parsed.coords;
    }

    if (parsed.needsServerResolve && parsed.mapsUrl) {
      const seq = ++resolveSeqRef.current;
      setCoords(null);
      setResolvingLink(true);
      try {
        const resolved = await resolveGoogleMapsShortUrl(parsed.mapsUrl, destination);
        if (seq !== resolveSeqRef.current) return null;
        if (resolved) {
          const nextCoords = { lat: resolved.lat, lng: resolved.lng };
          setCoords(nextCoords);
          setPinUpdatedInSession(true);
          if (resolved.placeName && !location.trim()) setLocation(resolved.placeName);
          if (resolved.placeName && !title.trim()) setTitle(resolved.placeName);
          if (!silent) {
            showToast(t('pinActive'), 'success');
            void triggerPhotoLookup(
              location.trim() || resolved.placeName || '',
              parsed.mapsUrl
            );
          }
          return nextCoords;
        }
        setResolveFailed(true);
        return null;
      } finally {
        if (seq === resolveSeqRef.current) {
          setResolvingLink(false);
        }
      }
    }

    return null;
  };

  // Auto-resolve an existing activity that already has a Google Maps link but no pin yet
  useEffect(() => {
    if (!open || !editingActivity?.mapsUrl) return;
    if (typeof editingActivity.lat === 'number' && typeof editingActivity.lng === 'number') return;
    const parsed = parseGoogleMapsInput(editingActivity.mapsUrl);
    if (!parsed?.mapsUrl) return;

    const seq = ++resolveSeqRef.current;
    let cancelled = false;
    void (async () => {
      if (parsed.coords) {
        if (!cancelled && seq === resolveSeqRef.current) setCoords(parsed.coords);
        return;
      }
      if (!parsed.needsServerResolve || !parsed.mapsUrl) return;
      setResolvingLink(true);
      try {
        const resolved = await resolveGoogleMapsShortUrl(parsed.mapsUrl, destination);
        if (cancelled || seq !== resolveSeqRef.current) return;
        if (resolved) {
          setCoords({ lat: resolved.lat, lng: resolved.lng });
        } else {
          setResolveFailed(true);
        }
      } finally {
        if (!cancelled && seq === resolveSeqRef.current) {
          setResolvingLink(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePasteFromClipboard = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip.trim()) {
        showToast(lang === 'id' ? 'Clipboard masih kosong' : 'Clipboard is empty', 'info');
        return;
      }
      await applyMapsLink(clip);
    } catch {
      showToast(
        lang === 'id'
          ? 'Tempel manual (Ctrl+V / tahan lama) di kolom Link'
          : 'Paste manually into the link field',
        'info'
      );
    }
  };

  const handleOpenGoogleMaps = () => {
    const q = encodeURIComponent(location.trim() || destination);
    window.open(`https://www.google.com/maps/search/?api=1&query=${q}`, '_blank', 'noopener');
  };

  const handleSubmit = async () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      showToast(
        lang === 'id' ? 'Isi nama aktivitas terlebih dahulu' : 'Please enter activity name',
        'warning'
      );
      return;
    }

    setSaving(true);
    try {
      let finalCoords = coords;
      const cleanMapsUrl = mapsUrlInput.trim();
      if (!finalCoords && cleanMapsUrl) {
        const parsed = parseGoogleMapsInput(cleanMapsUrl);
        if (parsed?.coords) {
          finalCoords = parsed.coords;
        } else if (parsed?.needsServerResolve && parsed.mapsUrl) {
          finalCoords = await applyMapsLink(parsed.mapsUrl, true);
        }
      }

      await onSave({
        title: cleanTitle,
        time: time || '09:00',
        category,
        location: location.trim() || destination,
        mapsUrl: cleanMapsUrl || undefined,
        photoUrl: photoCleared
          ? PHOTO_DISABLED_SENTINEL
          : (photoUrl.trim() || autoPhotoUrl || '').trim() || undefined,
        estimatedCost: Math.max(0, Number(cost) || 0),
        notes: notes.trim(),
        lat: finalCoords?.lat,
        lng: finalCoords?.lng,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={editingActivity ? t('editActivity') : t('newActivity')}
      footer={
        <div className="flex gap-2.5">
          {editingActivity && onDelete && (
            <AppButton
              variant="danger"
              aria-label={t('delete')}
              disabled={saving}
              onClick={() => {
                onClose();
                onDelete(editingActivity);
              }}
              className="!px-3.5"
            >
              <Trash2 className="w-4 h-4" />
            </AppButton>
          )}
          <AppButton className="flex-1 min-w-0" loading={saving} onClick={handleSubmit}>
            {t('saveTimeline')}
          </AppButton>
        </div>
      }
    >
      <div className="space-y-3.5 pt-1">
        {/* Hero Cover Photo Banner */}
        <div
          className="relative h-36 rounded-[var(--radius-lg)] overflow-hidden flex flex-col justify-between p-3 text-white"
          style={{
            background: 'linear-gradient(135deg, #0F766E 0%, #0D9488 68%, #14B8A6 100%)',
          }}
        >
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => void handleUploadPhoto(e)}
          />
          {(fetchingPhoto || (effectiveHeroPhoto && !isHeroLoaded)) && (
            <div
              aria-hidden="true"
              className="absolute inset-0 skeleton-shimmer opacity-25 pointer-events-none"
            />
          )}
          {effectiveHeroPhoto && (
            <>
              <img
                src={effectiveHeroPhoto}
                alt={title || location || destination}
                onLoad={() => setLoadedHeroUrl(effectiveHeroPhoto)}
                onError={() => setHeroImgFailed(true)}
                className={`absolute inset-0 w-full h-full object-cover pointer-events-none select-none transition-opacity duration-300 ${
                  isHeroLoaded ? 'opacity-100' : 'opacity-0'
                }`}
              />
              <div
                aria-hidden="true"
                className={`absolute inset-0 pointer-events-none transition-opacity duration-300 ${
                  isHeroLoaded ? 'opacity-100' : 'opacity-0'
                }`}
                style={{
                  background:
                    'linear-gradient(180deg, rgba(6, 28, 30, 0.22) 0%, rgba(6, 28, 30, 0.82) 100%)',
                }}
              />
            </>
          )}

          {/* Top Row: Category pill + Loading / Clear custom photo */}
          <div className="relative z-10 flex items-center justify-between gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-black/35 backdrop-blur-xs">
              {category}
            </span>
            <div className="flex items-center gap-1.5">
              {fetchingPhoto && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-black/35">
                  <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                  <span>{lang === 'id' ? 'Cari foto...' : 'Finding photo...'}</span>
                </span>
              )}
              {effectiveHeroPhoto && (
                <button
                  type="button"
                  onClick={() => {
                    setPhotoUrl('');
                    setAutoPhotoUrl(null);
                    setPhotoCleared(true);
                  }}
                  aria-label={lang === 'id' ? 'Hapus foto' : 'Remove photo'}
                  className="w-7 h-7 rounded-full bg-black/45 hover:bg-black/60 flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Bottom Row: Place preview title + Change Photo button */}
          <div className="relative z-10 flex items-end justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold leading-snug truncate">
                {title.trim() || location.trim() || destination}
              </p>
              {location.trim() && title.trim() && location.trim() !== title.trim() && (
                <p className="text-[11px] text-white/85 truncate">{location.trim()}</p>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {!photoUrl && (
                <button
                  type="button"
                  disabled={fetchingPhoto}
                  onClick={() => {
                    const locQuery = location.trim();
                    const cleanUrl = mapsUrlInput.trim() || undefined;
                    if (locQuery.length < 2 && !cleanUrl) {
                      showToast(
                        lang === 'id'
                          ? 'Isi kolom Lokasi / Alamat terlebih dahulu'
                          : 'Enter the Location / Address field first',
                        'info'
                      );
                      return;
                    }
                    void triggerPhotoLookup(locQuery, cleanUrl, true);
                  }}
                  aria-label={lang === 'id' ? 'Cari foto otomatis' : 'Find photo automatically'}
                  className="h-8 px-2 rounded-[var(--radius-sm)] bg-black/45 hover:bg-black/60 backdrop-blur-xs text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-60"
                >
                  <RefreshCw className={`w-3 h-3 ${fetchingPhoto ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>{lang === 'id' ? 'Cari Foto' : 'Find'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="h-8 px-2.5 rounded-[var(--radius-sm)] bg-black/45 hover:bg-black/60 backdrop-blur-xs text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{lang === 'id' ? 'Ganti' : 'Upload'}</span>
              </button>
            </div>
          </div>
        </div>

        <FormField label={t('activityTitle')} required>
          <input
            type="text"
            className="field-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('activityTitlePlaceholder')}
          />
        </FormField>

        <div className="grid grid-cols-2 gap-3">
          <FormField label={t('time')}>
            <input
              type="time"
              className="field-input"
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
          </FormField>
          <FormField label={t('category')}>
            <div className="select-wrap">
              <select
                className="field-select"
                value={category}
                onChange={(e) => setCategory(e.target.value as ActivityCategory)}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </FormField>
        </div>

        {/* Clean Location Name Input */}
        <FormField label={t('location')}>
          <input
            type="text"
            className="field-input"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder={t('locationPlaceholder')}
          />
        </FormField>

        {/* Structured 1-Tap Place Search + Manual Google Maps Link Fallback */}
        <MapsPinField
          searchQuery={location.trim()}
          destination={destination}
          hasCustomQuery={Boolean(location.trim())}
          mapsUrlInput={mapsUrlInput}
          coords={coords}
          pinStaleWarning={Boolean(
            editingActivity &&
              coords &&
              !pinUpdatedInSession &&
              location.trim().toLowerCase() !== (editingActivity.location ?? '').trim().toLowerCase()
          )}
          resolvingLink={resolvingLink}
          resolveFailed={resolveFailed}
          onSelectPlace={(place) => {
            resolveSeqRef.current += 1;
            setCoords({ lat: place.lat, lng: place.lng });
            setPinUpdatedInSession(true);
            setMapsUrlInput(place.mapsUrl);
            setResolvingLink(false);
            setResolveFailed(false);
            if (!location.trim()) setLocation(place.name);
            if (!title.trim()) setTitle(place.name);
            showToast(t('pinActive'), 'success');
            void triggerPhotoLookup(location.trim() || place.name, place.mapsUrl);
          }}
          onChangeUrl={(raw) => void applyMapsLink(raw)}
          onClearAll={() => {
            resolveSeqRef.current += 1;
            setMapsUrlInput('');
            setCoords(null);
            setResolvingLink(false);
            setResolveFailed(false);
          }}
          onPasteClipboard={() => void handlePasteFromClipboard()}
          onOpenGoogleMaps={handleOpenGoogleMaps}
          onRetryResolve={() => {
            if (mapsUrlInput && !resolvingLink) {
              void applyMapsLink(mapsUrlInput);
            }
          }}
        />

        <FormField label={t('estimatedCost')}>
          <CurrencyInput
            value={cost}
            onChange={setCost}
            prefix="Rp"
            placeholder="0"
          />
        </FormField>

        <FormField label={t('notes')}>
          <textarea
            className="field-textarea"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t('notesPlaceholder')}
          />
        </FormField>
      </div>
    </BottomSheet>
  );
};
