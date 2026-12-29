import React from 'react';
import { m } from 'motion/react';
import { ClipboardPaste, ExternalLink, Loader2, MapPin, RefreshCw, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { MOTION_DURATION } from '../../motion/presets';
import { AppButton } from '../ui';

interface MapsPinFieldProps {
  searchQuery: string;
  hasCustomQuery: boolean;
  mapsUrlInput: string;
  hasCoords: boolean;
  resolvingLink: boolean;
  resolveFailed: boolean;
  onChangeUrl: (raw: string) => void;
  onClearAll: () => void;
  onPasteClipboard: () => void;
  onOpenGoogleMaps: () => void;
  onRetryResolve: () => void;
}

export const MapsPinField: React.FC<MapsPinFieldProps> = ({
  searchQuery,
  hasCustomQuery,
  mapsUrlInput,
  hasCoords,
  resolvingLink,
  resolveFailed,
  onChangeUrl,
  onClearAll,
  onPasteClipboard,
  onOpenGoogleMaps,
  onRetryResolve,
}) => {
  const { t } = useApp();

  const step1Label = hasCustomQuery
    ? t('mapsStep1WithQuery').replace('{query}', searchQuery)
    : t('mapsStep1Title');

  return (
    <section
      aria-labelledby="maps-pin-section-title"
      className="rounded-[var(--radius-lg)] p-3.5 space-y-3"
      style={{
        background: 'var(--bg-canvas)',
        border: '1px solid var(--border-subtle)',
      }}
    >
      {/* Header: Purpose + Status Pill */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <h3
              id="maps-pin-section-title"
              className="text-xs font-semibold leading-tight"
              style={{ color: 'var(--text-primary)' }}
            >
              {t('mapsPinTitle')}
            </h3>
            <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
              ({t('mapsPinOptional')})
            </span>
          </div>
          <p className="text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--text-muted)' }}>
            {t('mapsPinDesc')}
          </p>
        </div>

        {resolvingLink ? (
          <span
            className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-semibold shrink-0"
            style={{
              background: 'var(--brand-primary-soft)',
              color: 'var(--brand-primary)',
            }}
          >
            <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
            <span>{t('mapsPinBadgeLoading')}</span>
          </span>
        ) : hasCoords ? (
          <span
            className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-semibold shrink-0"
            style={{
              background: 'var(--status-success-soft)',
              color: 'var(--status-success)',
            }}
          >
            <MapPin className="w-3 h-3" aria-hidden="true" />
            <span>{t('mapsPinBadgeActive')}</span>
          </span>
        ) : null}
      </div>

      {/* Step 1: Prominent Google Maps Search CTA (min 48px touch target) */}
      <m.button
        type="button"
        onClick={onOpenGoogleMaps}
        whileTap={{ scale: 0.985 }}
        transition={{ duration: MOTION_DURATION.micro }}
        className="w-full min-h-[48px] px-3 py-2.5 rounded-[var(--radius-md)] flex items-center gap-2.5 text-left cursor-pointer focus-ring-visible transition-opacity hover:opacity-90"
        style={{
          background: 'var(--brand-primary-soft)',
          border: '1px solid var(--brand-primary)',
        }}
      >
        <span
          className="w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0"
          style={{
            background: 'var(--brand-primary)',
            color: 'var(--brand-on-primary)',
          }}
          aria-hidden="true"
        >
          1
        </span>
        <div className="min-w-0 flex-1">
          <div
            className="text-xs font-semibold truncate"
            style={{ color: 'var(--brand-primary)' }}
          >
            {step1Label}
          </div>
          <div
            className="text-[11px] leading-snug mt-0.5"
            style={{ color: 'var(--text-secondary)' }}
          >
            {t('mapsStep1Guide')}
          </div>
        </div>
        <ExternalLink
          className="w-4 h-4 shrink-0"
          style={{ color: 'var(--brand-primary)' }}
          aria-hidden="true"
        />
      </m.button>

      {/* Step 2: Paste Link Input + Clipboard Action */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="act-maps-url"
            className="inline-flex items-center gap-2 text-xs font-semibold"
            style={{ color: 'var(--text-secondary)' }}
          >
            <span
              className="w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0"
              style={{
                background: 'var(--bg-subtle)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)',
              }}
              aria-hidden="true"
            >
              2
            </span>
            <span>{t('mapsStep2Label')}</span>
          </label>

          {hasCoords && !mapsUrlInput && (
            <button
              type="button"
              onClick={onClearAll}
              className="text-[11px] font-semibold cursor-pointer hover:opacity-80 focus-ring-visible rounded px-1 py-0.5"
              style={{ color: 'var(--text-muted)' }}
            >
              {t('clearPin')}
            </button>
          )}
        </div>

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

        {/* Contextual Feedback Row */}
        {resolvingLink ? (
          <p className="text-[11px] flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
            <Loader2 className="w-3 h-3 animate-spin shrink-0" style={{ color: 'var(--brand-primary)' }} />
            <span>{t('mapsResolvingHint')}</span>
          </p>
        ) : resolveFailed ? (
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <p className="text-[11px] leading-snug" style={{ color: 'var(--status-warning)' }}>
              {t('mapsResolveFailedHint')}
            </p>
            <button
              type="button"
              onClick={onRetryResolve}
              className="inline-flex items-center gap-1 text-xs font-semibold shrink-0 px-2 py-1 rounded-[var(--radius-sm)] cursor-pointer hover:opacity-80 focus-ring-visible"
              style={{
                background: 'var(--brand-primary-soft)',
                color: 'var(--brand-primary)',
              }}
            >
              <RefreshCw className="w-3 h-3" />
              <span>{t('retryBtn')}</span>
            </button>
          </div>
        ) : hasCoords && !mapsUrlInput ? (
          <p className="text-[11px] leading-snug" style={{ color: 'var(--text-muted)' }}>
            {t('mapsPinReplaceHint')}
          </p>
        ) : null}
      </div>
    </section>
  );
};
