import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, m } from 'motion/react';
import { X } from 'lucide-react';
import { MOTION_EASE } from '../../motion/presets';
import { SAFE_AREA_BOTTOM } from '../../platform/safeArea';

interface SnackbarProps {
  open: boolean;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  onClose: () => void;
  durationMs?: number;
}

export const Snackbar: React.FC<SnackbarProps> = ({
  open,
  message,
  actionLabel,
  onAction,
  onClose,
  durationMs = 4500,
}) => {
  useEffect(() => {
    if (!open || durationMs <= 0) return;
    const timer = window.setTimeout(onClose, durationMs);
    return () => window.clearTimeout(timer);
  }, [open, durationMs, onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <m.div
          key="app-snackbar"
          initial={{ opacity: 0, y: 18, x: '-50%' }}
          animate={{ opacity: 1, y: 0, x: '-50%' }}
          exit={{ opacity: 0, y: 14, x: '-50%' }}
          transition={{ duration: 0.18, ease: MOTION_EASE.standard }}
          role="status"
          aria-live="polite"
          className="fixed left-1/2 w-[calc(100%-32px)] max-w-[440px] px-4 py-3 rounded-[var(--radius-md)] flex items-center justify-between gap-3 border"
          style={{
            bottom: `calc(var(--bottom-nav-height) + var(--space-3) + ${SAFE_AREA_BOTTOM})`,
            zIndex: 'var(--z-toast)',
            background: 'var(--bg-surface-elevated)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
            boxShadow: 'var(--shadow-md)',
          }}
        >
          <span className="text-sm font-medium truncate">{message}</span>
          <div className="flex items-center gap-1.5 shrink-0">
            {actionLabel && onAction && (
              <button
                type="button"
                onClick={() => {
                  onAction();
                  onClose();
                }}
                className="text-xs font-bold px-2.5 py-1.5 rounded-[var(--radius-sm)] cursor-pointer transition-opacity hover:opacity-80 focus-ring-visible"
                style={{
                  color: 'var(--brand-primary)',
                  background: 'var(--brand-primary-soft)',
                }}
              >
                {actionLabel}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup notifikasi"
              className="w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-opacity hover:opacity-80 focus-ring-visible"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </m.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
