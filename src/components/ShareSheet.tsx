import React, { useRef } from 'react';
import { Download, Link2, MessageCircle, Upload } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { SharedTripPayload, Trip } from '../types/models';
import {
  buildWhatsAppSummary,
  createCompressedShareUrl,
  exportTripPayload,
  importTripPayload,
} from '../utils/shareUtils';
import { BottomSheet } from './BottomSheet';

interface ShareSheetProps {
  open: boolean;
  onClose: () => void;
  trip: Trip | null;
}

export const ShareSheet: React.FC<ShareSheetProps> = ({ open, onClose, trip }) => {
  const { t, showToast, setActiveTripId, lang } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleCopyLink = async () => {
    if (!trip?.id) return;
    const url = await createCompressedShareUrl(trip.id);
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      showToast(lang === 'id' ? 'Share link terkompresi disalin!' : 'Compressed share link copied!');
    } catch {
      showToast(lang === 'id' ? 'Link siap dibagikan' : 'Link ready to share');
    }
  };

  const handleCopyWhatsApp = async () => {
    if (!trip?.id) return;
    const text = await buildWhatsAppSummary(trip.id);
    try {
      await navigator.clipboard.writeText(text);
      showToast(lang === 'id' ? 'Ringkasan WhatsApp disalin!' : 'WhatsApp summary copied!');
    } catch {
      showToast(lang === 'id' ? 'Gagal menyalin ke clipboard' : 'Clipboard copy failed');
    }
  };

  const handleExportJson = async () => {
    if (!trip?.id) return;
    const payload = await exportTripPayload(trip.id);
    if (!payload) return;
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${trip.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(lang === 'id' ? 'File JSON diunduh!' : 'JSON file downloaded!');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as SharedTripPayload;
      if (!parsed || parsed.v !== 1 || !parsed.trip?.name) {
        throw new Error('Invalid schema');
      }
      const newTripId = await importTripPayload(parsed);
      setActiveTripId(newTripId);
      onClose();
      showToast(lang === 'id' ? `Trip "${parsed.trip.name}" diimpor!` : `Imported "${parsed.trip.name}"!`);
    } catch {
      showToast(lang === 'id' ? 'File JSON tidak valid' : 'Invalid JSON trip file');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <BottomSheet open={open} onClose={onClose} title={t('shareTitle')}>
      <div className="space-y-3 pt-1">
        <button
          type="button"
          onClick={handleCopyLink}
          className="w-full p-3.5 rounded-2xl border flex items-center justify-between gap-3 text-left cursor-pointer transition hover:opacity-90"
          style={{ background: 'var(--app-surface-2)', borderColor: 'var(--app-border)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: 'var(--app-primary-soft)', color: 'var(--app-primary)' }}
            >
              <Link2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold truncate">{t('shareLinkTitle')}</p>
              <p className="text-xs mt-0.5 truncate" style={{ color: 'var(--app-text-3)' }}>
                {t('shareLinkDesc')}
              </p>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={handleCopyWhatsApp}
          className="w-full p-3.5 rounded-2xl border flex items-center justify-between gap-3 text-left cursor-pointer transition hover:opacity-90"
          style={{ background: 'var(--app-surface-2)', borderColor: 'var(--app-border)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: 'var(--app-success-soft)', color: 'var(--app-success)' }}
            >
              <MessageCircle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold truncate">{t('shareWaTitle')}</p>
              <p className="text-xs mt-0.5 truncate" style={{ color: 'var(--app-text-3)' }}>
                {t('shareWaDesc')}
              </p>
            </div>
          </div>
        </button>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleExportJson}
            className="h-12 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            style={{ background: 'var(--app-surface)', borderColor: 'var(--app-border)' }}
          >
            <Download className="w-4 h-4" />
            <span>{t('exportJson')}</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-12 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            style={{ background: 'var(--app-surface)', borderColor: 'var(--app-border)' }}
          >
            <Upload className="w-4 h-4" />
            <span>{t('importJson')}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={handleImportJson}
          />
        </div>
      </div>
    </BottomSheet>
  );
};
