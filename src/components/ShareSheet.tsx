import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Download,
  Link2,
  Loader2,
  MessageCircle,
  Share2,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { SharedTripPayload, Trip } from '../types/models';
import { triggerHapticLight } from '../platform/safeArea';
import {
  buildWhatsAppSummary,
  createShortShareUrl,
  decodeSharedTripFromInput,
  exportTripPayload,
  importTripPayload,
} from '../utils/shareUtils';
import { BottomSheet } from './BottomSheet';
import { AppButton, SegmentedControl } from './ui';

interface ShareSheetProps {
  open: boolean;
  onClose: () => void;
  trip: Trip | null;
}

export const ShareSheet: React.FC<ShareSheetProps> = ({ open, onClose, trip }) => {
  const { t, showToast, setActiveTripId, lang } = useApp();
  const [mode, setMode] = useState<'send' | 'receive'>('send');
  const activeMode: 'send' | 'receive' = trip ? mode : 'receive';
  const [linkInput, setLinkInput] = useState('');
  const [decodedPreview, setDecodedPreview] = useState<SharedTripPayload | null>(null);
  const [decodingLink, setDecodingLink] = useState(false);
  const [creatingLink, setCreatingLink] = useState(false);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    const trimmed = linkInput.trim();
    if (!trimmed) {
      let active = true;
      void Promise.resolve().then(() => {
        if (active) {
          setDecodedPreview(null);
          setDecodingLink(false);
        }
      });
      return () => {
        active = false;
      };
    }

    let cancelled = false;
    void (async () => {
      setDecodingLink(true);
      try {
        const parsed = await decodeSharedTripFromInput(trimmed);
        if (!cancelled) setDecodedPreview(parsed);
      } finally {
        if (!cancelled) setDecodingLink(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [linkInput]);

  const handleCopyLink = async () => {
    if (!trip?.id) return;
    setCreatingLink(true);
    try {
      const result = await createShortShareUrl(trip.id);
      if (!result) return;
      await navigator.clipboard.writeText(result.url);
      triggerHapticLight();
      showToast(
        result.shortened
          ? lang === 'id'
            ? 'Link pendek trip disalin!'
            : 'Short trip link copied!'
          : lang === 'id'
            ? 'Link trip disalin!'
            : 'Trip link copied!',
        'success'
      );
    } catch {
      showToast(lang === 'id' ? 'Gagal menyalin link' : 'Failed to copy link', 'warning');
    } finally {
      setCreatingLink(false);
    }
  };

  const handleNativeShare = async () => {
    if (!trip?.id || !canNativeShare) return;
    setCreatingLink(true);
    try {
      const result = await createShortShareUrl(trip.id);
      if (!result) return;
      await navigator.share({
        title: `TripFlow — ${trip.name}`,
        text:
          lang === 'id'
            ? `Salin link ini lalu tempel di menu Terima Trip pada TripFlow:`
            : `Copy this link and paste it in TripFlow → Receive Trip:`,
        url: result.url,
      });
    } catch {
      // user cancelled share dialog
    } finally {
      setCreatingLink(false);
    }
  };

  const handleCopyWhatsApp = async () => {
    if (!trip?.id) return;
    const text = await buildWhatsAppSummary(trip.id);
    try {
      await navigator.clipboard.writeText(text);
      triggerHapticLight();
      showToast(lang === 'id' ? 'Ringkasan WhatsApp disalin!' : 'WhatsApp summary copied!', 'success');
    } catch {
      showToast(lang === 'id' ? 'Gagal menyalin ke clipboard' : 'Clipboard copy failed', 'warning');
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
    showToast(lang === 'id' ? 'File backup JSON diunduh!' : 'JSON backup downloaded!', 'success');
  };

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        setLinkInput(text.trim());
        triggerHapticLight();
      } else {
        showToast(lang === 'id' ? 'Clipboard masih kosong' : 'Clipboard is empty', 'warning');
      }
    } catch {
      showToast(
        lang === 'id' ? 'Tempel manual di kotak input' : 'Paste manually into the input box',
        'info'
      );
    }
  };

  const handleImportFromLink = async () => {
    if (!decodedPreview) return;
    setImporting(true);
    try {
      const newTripId = await importTripPayload(decodedPreview);
      setActiveTripId(newTripId);
      setLinkInput('');
      triggerHapticLight();
      onClose();
      showToast(
        lang === 'id'
          ? `Trip "${decodedPreview.trip.name}" berhasil masuk!`
          : `"${decodedPreview.trip.name}" imported!`,
        'success'
      );
    } finally {
      setImporting(false);
    }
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
      triggerHapticLight();
      onClose();
      showToast(
        lang === 'id' ? `Trip "${parsed.trip.name}" berhasil masuk!` : `Imported "${parsed.trip.name}"!`,
        'success'
      );
    } catch {
      showToast(lang === 'id' ? 'File JSON tidak valid' : 'Invalid JSON trip file', 'error');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <BottomSheet open={open} onClose={onClose} title={t('shareTitle')}>
      <div className="space-y-4 pt-1">
        <SegmentedControl
          value={activeMode}
          onChange={setMode}
          options={[
            { value: 'send', label: t('shareTabSend') },
            { value: 'receive', label: t('shareTabReceive') },
          ]}
        />

        {activeMode === 'send' ? (
          <div className="space-y-3">
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {t('shareSendGuide')}
            </p>

            {/* Primary: Share Link (Android <-> iOS) */}
            <div
              className="p-3.5 rounded-[var(--radius-lg)] border space-y-3"
              style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-start gap-3">
                <div
                  className="w-10 h-10 rounded-[var(--radius-md)] flex items-center justify-center shrink-0"
                  style={{
                    background: 'var(--brand-primary-soft)',
                    color: 'var(--brand-primary)',
                  }}
                >
                  <Link2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold">{t('shareLinkTitle')}</p>
                  <p className="text-xs mt-0.5 leading-snug" style={{ color: 'var(--text-muted)' }}>
                    {t('shareLinkDesc')}
                  </p>
                </div>
              </div>

              <div className="flex gap-2">
                {canNativeShare && (
                  <AppButton
                    size="sm"
                    className="flex-1"
                    loading={creatingLink}
                    leftIcon={<Share2 className="w-3.5 h-3.5" />}
                    onClick={handleNativeShare}
                  >
                    {t('shareNowBtn')}
                  </AppButton>
                )}
                <AppButton
                  size="sm"
                  variant={canNativeShare ? 'secondary' : 'primary'}
                  className="flex-1"
                  loading={creatingLink}
                  leftIcon={<Copy className="w-3.5 h-3.5" />}
                  onClick={handleCopyLink}
                >
                  {t('copyLinkBtn')}
                </AppButton>
              </div>
            </div>

            {/* Secondary: WhatsApp Text Summary */}
            <button
              type="button"
              onClick={handleCopyWhatsApp}
              className="w-full p-3.5 rounded-[var(--radius-lg)] border flex items-center gap-3 text-left cursor-pointer transition-opacity hover:opacity-90"
              style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
            >
              <div
                className="w-10 h-10 rounded-[var(--radius-md)] flex items-center justify-center shrink-0"
                style={{
                  background: 'var(--status-success-soft)',
                  color: 'var(--status-success)',
                }}
              >
                <MessageCircle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold truncate">{t('shareWaTitle')}</p>
                <p className="text-xs mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                  {t('shareWaDesc')}
                </p>
              </div>
            </button>

            {/* Backup File */}
            <AppButton
              fullWidth
              variant="secondary"
              leftIcon={<Download className="w-4 h-4" />}
              onClick={handleExportJson}
            >
              {t('exportJson')}
            </AppButton>
          </div>
        ) : (
          <div className="space-y-3.5">
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {t('shareReceiveGuide')}
            </p>

            {/* Paste Link Box (Best for Android -> iOS PWA) */}
            <div
              className="p-3.5 rounded-[var(--radius-lg)] border space-y-3"
              style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex gap-2">
                <input
                  type="text"
                  className="field-input flex-1"
                  value={linkInput}
                  onChange={(e) => setLinkInput(e.target.value)}
                  placeholder={t('pasteLinkPlaceholder')}
                />
                <AppButton
                  variant="secondary"
                  className="shrink-0"
                  leftIcon={<ClipboardPaste className="w-4 h-4" />}
                  onClick={handlePasteFromClipboard}
                >
                  {t('pasteBtn')}
                </AppButton>
              </div>

              {decodingLink ? (
                <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" style={{ color: 'var(--brand-primary)' }} />
                  <span>{lang === 'id' ? 'Membuka link trip...' : 'Reading trip link...'}</span>
                </div>
              ) : decodedPreview ? (
                <div
                  className="rounded-[var(--radius-md)] px-3 py-2.5 border flex items-center gap-2 text-xs"
                  style={{
                    background: 'var(--status-success-soft)',
                    borderColor: 'var(--status-success)',
                    color: 'var(--status-success)',
                  }}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <div className="min-w-0">
                    <p className="font-bold truncate">{decodedPreview.trip.name}</p>
                    <p className="text-[11px] opacity-90">
                      {decodedPreview.trip.destination} • {decodedPreview.trip.daysCount} {t('days')}{' '}
                      • {decodedPreview.activities.length}{' '}
                      {lang === 'id' ? 'aktivitas' : 'activities'}
                    </p>
                  </div>
                </div>
              ) : linkInput.trim().length > 0 ? (
                <p className="text-xs font-medium" style={{ color: 'var(--status-danger)' }}>
                  {t('invalidShareLink')}
                </p>
              ) : null}

              <AppButton
                fullWidth
                loading={importing}
                disabled={!decodedPreview}
                onClick={handleImportFromLink}
              >
                {t('importTripNowBtn')}
              </AppButton>
            </div>

            {/* Fallback: Import JSON file */}
            <AppButton
              fullWidth
              variant="secondary"
              leftIcon={<Upload className="w-4 h-4" />}
              onClick={() => fileInputRef.current?.click()}
            >
              {t('importJson')}
            </AppButton>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={handleImportJson}
            />
          </div>
        )}
      </div>
    </BottomSheet>
  );
};
