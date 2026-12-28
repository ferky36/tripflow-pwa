import React from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, m } from 'motion/react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { useApp, type ToastVariant } from '../context/AppContext';
import { MOTION_EASE } from '../motion/presets';
import { SAFE_AREA_TOP } from '../platform/safeArea';

const VARIANT_META: Record<
  ToastVariant,
  { icon: React.ReactNode; color: string; bg: string }
> = {
  success: {
    icon: <CheckCircle2 className="w-4 h-4 shrink-0" />,
    color: 'var(--status-success)',
    bg: 'var(--bg-surface-elevated)',
  },
  error: {
    icon: <AlertCircle className="w-4 h-4 shrink-0" />,
    color: 'var(--status-danger)',
    bg: 'var(--bg-surface-elevated)',
  },
  warning: {
    icon: <AlertTriangle className="w-4 h-4 shrink-0" />,
    color: 'var(--status-warning)',
    bg: 'var(--bg-surface-elevated)',
  },
  info: {
    icon: <Info className="w-4 h-4 shrink-0" />,
    color: 'var(--status-info)',
    bg: 'var(--bg-surface-elevated)',
  },
};

export const Toast: React.FC = () => {
  const { toastMessage, toastVariant } = useApp();
  const meta = VARIANT_META[toastVariant];

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {toastMessage && (
        <m.div
          key="global-toast"
          initial={{ opacity: 0, y: -16, x: '-50%' }}
          animate={{ opacity: 1, y: 0, x: '-50%' }}
          exit={{ opacity: 0, y: -12, x: '-50%' }}
          transition={{ duration: 0.18, ease: MOTION_EASE.standard }}
          role="status"
          aria-live="polite"
          className="fixed left-1/2 px-4 py-2.5 rounded-full text-xs font-semibold flex items-center gap-2 whitespace-nowrap max-w-[90vw] border"
          style={{
            top: `calc(var(--space-3) + ${SAFE_AREA_TOP})`,
            zIndex: 'var(--z-toast)',
            background: meta.bg,
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
            boxShadow: 'var(--shadow-md)',
          }}
        >
          <span style={{ color: meta.color }} className="flex items-center">
            {meta.icon}
          </span>
          <span className="truncate">{toastMessage}</span>
        </m.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
