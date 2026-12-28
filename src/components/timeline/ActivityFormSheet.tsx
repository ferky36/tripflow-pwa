import React, { useState } from 'react';
import { ClipboardPaste, ExternalLink, Loader2, MapPin, Trash2, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { Activity, ActivityCategory } from '../../types/models';
import { parseGoogleMapsInput, resolveGoogleMapsShortUrl } from '../../utils/geoUtils';
import { BottomSheet } from '../BottomSheet';
import { AppButton, FormField } from '../ui';

const CATEGORIES: ActivityCategory[] = ['Wisata', 'Kuliner', 'Transport', 'Hotel', 'Belanja', 'Lainnya'];

export interface ActivitySubmitPayload {
  title: string;
  time: string;
  category: ActivityCategory;
  location: string;
  mapsUrl?: string;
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
  const [cost, setCost] = useState(
    editingActivity?.estimatedCost ? String(editingActivity.estimatedCost) : ''
  );
  const [notes, setNotes] = useState(editingActivity?.notes ?? '');
  const [resolvingLink, setResolvingLink] = useState(false);
  const [saving, setSaving] = useState(false);

  const applyMapsLink = async (raw: string) => {
    setMapsUrlInput(raw);
    const parsed = parseGoogleMapsInput(raw);
    if (!parsed) {
      if (!raw.trim()) setCoords(null);
      return;
    }
    if (parsed.mapsUrl) setMapsUrlInput(parsed.mapsUrl);
    if (parsed.coords) setCoords(parsed.coords);
    if (parsed.placeName && !location.trim()) setLocation(parsed.placeName);
    if (parsed.placeName && !title.trim()) setTitle(parsed.placeName);

    if (parsed.isShortLink && parsed.mapsUrl && !parsed.coords) {
      setResolvingLink(true);
      try {
        const resolved = await resolveGoogleMapsShortUrl(parsed.mapsUrl);
        if (resolved) {
          setCoords({ lat: resolved.lat, lng: resolved.lng });
          if (resolved.placeName && !location.trim()) setLocation(resolved.placeName);
          if (resolved.placeName && !title.trim()) setTitle(resolved.placeName);
          showToast(t('pinActive'), 'success');
        }
      } finally {
        setResolvingLink(false);
      }
    }
  };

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
    const q = encodeURIComponent(location.trim() || title.trim() || destination);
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
      await onSave({
        title: cleanTitle,
        time: time || '09:00',
        category,
        location: location.trim() || destination,
        mapsUrl: mapsUrlInput.trim() || undefined,
        estimatedCost: Math.max(0, Number(cost) || 0),
        notes: notes.trim(),
        lat: coords?.lat,
        lng: coords?.lng,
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
          <AppButton fullWidth loading={saving} onClick={handleSubmit}>
            {t('saveTimeline')}
          </AppButton>
        </div>
      }
    >
      <div className="space-y-3.5 pt-1">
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

        {/* Clean Google Maps Link Input (Single Flow) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="act-maps-url" className="field-label">
              {t('mapsLinkLabel')}
            </label>
            <button
              type="button"
              onClick={handleOpenGoogleMaps}
              className="text-xs font-semibold inline-flex items-center gap-1 cursor-pointer hover:opacity-80"
              style={{ color: 'var(--brand-primary)' }}
            >
              <span>{t('searchOnGmaps')}</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <input
                id="act-maps-url"
                type="url"
                className={`field-input ${mapsUrlInput ? '!pr-9' : ''}`}
                value={mapsUrlInput}
                onChange={(e) => applyMapsLink(e.target.value)}
                placeholder={t('mapsLinkPlaceholder')}
              />
              {mapsUrlInput && (
                <button
                  type="button"
                  onClick={() => {
                    setMapsUrlInput('');
                    setCoords(null);
                  }}
                  aria-label="Hapus link"
                  className="w-6 h-6 rounded-full flex items-center justify-center absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer hover:opacity-80"
                  style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <AppButton
              variant="secondary"
              onClick={handlePasteFromClipboard}
              className="shrink-0 !px-3.5"
              leftIcon={<ClipboardPaste className="w-3.5 h-3.5" />}
            >
              {t('pasteLink')}
            </AppButton>
          </div>
          <p className="text-[11px] flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
            {resolvingLink ? (
              <>
                <Loader2 className="w-3 h-3 animate-spin shrink-0" style={{ color: 'var(--brand-primary)' }} />
                <span>{lang === 'id' ? 'Mengambil koordinat pin dari Google Maps...' : 'Resolving map pin from Google Maps...'}</span>
              </>
            ) : coords ? (
              <>
                <MapPin className="w-3 h-3 shrink-0" style={{ color: 'var(--status-success)' }} />
                <span style={{ color: 'var(--status-success)' }}>{t('pinActive')}</span>
              </>
            ) : (
              <span>{t('mapsLinkHint')}</span>
            )}
          </p>
        </div>

        <FormField label={t('estimatedCost')}>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            className="field-input"
            value={cost}
            onChange={(e) => setCost(e.target.value)}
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
