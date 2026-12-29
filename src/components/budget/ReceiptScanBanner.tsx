import React, { useEffect, useRef, useState } from 'react';
import { m } from 'motion/react';
import { AlertTriangle, Camera, CheckCircle2, ChevronRight, Loader2, RefreshCw } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { MOTION_DURATION } from '../../motion/presets';
import { scanReceiptFile, type ScannedReceiptData } from '../../utils/receiptScanner';

interface ReceiptScanBannerProps {
  isGroupTrip: boolean;
  onScanned: (receipt: ScannedReceiptData, provider: 'gemini' | 'groq') => void;
}

export const ReceiptScanBanner: React.FC<ReceiptScanBannerProps> = ({
  isGroupTrip,
  onScanned,
}) => {
  const { lang } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [status, setStatus] = useState<'idle' | 'scanning' | 'success' | 'error'>('idle');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [statusText, setStatusText] = useState('');

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const openPicker = () => {
    if (status === 'scanning') return;
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const localUrl = URL.createObjectURL(file);
    setPreviewUrl(localUrl);
    setStatus('scanning');
    setStatusText('');

    try {
      const { result, previewUrl: nextUrl } = await scanReceiptFile(file, lang);
      URL.revokeObjectURL(nextUrl);

      if (result.offline) {
        setStatus('error');
        setStatusText(
          lang === 'id'
            ? 'Sedang offline — lanjutkan isi manual di bawah.'
            : 'Offline — continue entering manually below.'
        );
        return;
      }

      if (!result.receipt) {
        setStatus('error');
        setStatusText(
          lang === 'id'
            ? 'Struk belum terbaca (buram / limit). Isi manual atau foto ulang.'
            : 'Could not read receipt. Enter manually or retake photo.'
        );
        return;
      }

      const provider: 'gemini' | 'groq' = result.provider === 'groq' ? 'groq' : 'gemini';
      onScanned(result.receipt, provider);
      setStatus('success');

      const itemCount = result.receipt.items.length;
      const providerLabel = provider === 'groq' ? 'Groq' : 'Gemini';
      if (isGroupTrip && itemCount > 0) {
        setStatusText(
          lang === 'id'
            ? `${itemCount} item terbaca (${providerLabel}) — tinggal pilih pemesan per menu.`
            : `${itemCount} items read (${providerLabel}) — tap who ordered each item.`
        );
      } else {
        setStatusText(
          lang === 'id'
            ? `Total & nama tempat terbaca (${providerLabel}).`
            : `Total & merchant filled (${providerLabel}).`
        );
      }
    } catch {
      setStatus('error');
      setStatusText(
        lang === 'id'
          ? 'Gagal memproses foto. Silakan isi manual di bawah.'
          : 'Failed to process photo. Please fill manually below.'
      );
    }
  };

  return (
    <div>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void handleFileChange(e)}
      />

      {status === 'idle' && (
        <m.button
          type="button"
          onClick={openPicker}
          whileTap={{ scale: 0.985 }}
          transition={{ duration: MOTION_DURATION.micro }}
          className="w-full min-h-[54px] px-3 py-2.5 rounded-[var(--radius-lg)] border flex items-center gap-3 text-left cursor-pointer focus-ring-visible transition-opacity hover:opacity-90"
          style={{
            background: 'var(--brand-primary-soft)',
            borderColor: 'var(--brand-primary)',
          }}
        >
          <span
            className="w-9 h-9 rounded-[var(--radius-md)] flex items-center justify-center shrink-0"
            style={{
              background: 'var(--brand-primary)',
              color: 'var(--brand-on-primary)',
            }}
            aria-hidden="true"
          >
            <Camera className="w-4 h-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold leading-tight" style={{ color: 'var(--brand-primary)' }}>
              {lang === 'id' ? 'Scan Struk Otomatis' : 'Auto Scan Receipt'}
            </p>
            <p className="text-[11px] leading-snug mt-0.5 truncate" style={{ color: 'var(--text-secondary)' }}>
              {lang === 'id'
                ? 'Foto nota untuk isi item, pajak & total otomatis'
                : 'Snap a receipt to auto-fill items, tax & total'}
            </p>
          </div>
          <ChevronRight className="w-4 h-4 shrink-0" style={{ color: 'var(--brand-primary)' }} aria-hidden="true" />
        </m.button>
      )}

      {status === 'scanning' && (
        <div
          className="rounded-[var(--radius-lg)] p-3 border flex items-center gap-3"
          style={{
            background: 'var(--brand-primary-soft)',
            borderColor: 'var(--brand-primary)',
          }}
        >
          {previewUrl && (
            <img
              src={previewUrl}
              alt="Receipt preview"
              className="w-10 h-12 rounded-[var(--radius-sm)] object-cover shrink-0 border"
              style={{ borderColor: 'var(--border-subtle)' }}
            />
          )}
          <div className="min-w-0 flex-1">
            <p
              className="text-xs font-bold inline-flex items-center gap-1.5"
              style={{ color: 'var(--brand-primary)' }}
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
              <span>{lang === 'id' ? 'Membaca struk...' : 'Reading receipt...'}</span>
            </p>
            <p className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--text-secondary)' }}>
              {lang === 'id'
                ? 'Mendeteksi menu, harga, pajak & diskon'
                : 'Detecting items, prices, tax & discounts'}
            </p>
          </div>
        </div>
      )}

      {status === 'success' && (
        <div
          className="rounded-[var(--radius-md)] px-3 py-2 border flex items-center justify-between gap-2"
          style={{
            background: 'var(--status-success-soft)',
            borderColor: 'var(--status-success)',
          }}
        >
          <p
            className="text-[11px] font-semibold flex items-center gap-1.5 min-w-0"
            style={{ color: 'var(--status-success)' }}
          >
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{statusText}</span>
          </p>
          <button
            type="button"
            onClick={openPicker}
            className="text-[11px] font-semibold shrink-0 cursor-pointer hover:opacity-80 focus-ring-visible rounded px-1.5 py-0.5"
            style={{ color: 'var(--text-primary)' }}
          >
            {lang === 'id' ? 'Scan ulang' : 'Rescan'}
          </button>
        </div>
      )}

      {status === 'error' && (
        <div
          className="rounded-[var(--radius-md)] px-3 py-2 border flex items-center justify-between gap-2"
          style={{
            background: 'var(--status-warning-soft)',
            borderColor: 'var(--status-warning)',
          }}
        >
          <p
            className="text-[11px] font-medium flex items-center gap-1.5 min-w-0"
            style={{ color: 'var(--status-warning)' }}
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="leading-snug">{statusText}</span>
          </p>
          <button
            type="button"
            onClick={openPicker}
            className="inline-flex items-center gap-1 text-[11px] font-semibold shrink-0 px-2 py-1 rounded-[var(--radius-sm)] cursor-pointer hover:opacity-80 focus-ring-visible"
            style={{ background: 'var(--bg-surface)', color: 'var(--text-primary)' }}
          >
            <RefreshCw className="w-3 h-3" aria-hidden="true" />
            <span>{lang === 'id' ? 'Foto ulang' : 'Retry'}</span>
          </button>
        </div>
      )}
    </div>
  );
};
