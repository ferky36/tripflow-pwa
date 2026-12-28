import React from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, m } from 'motion/react';
import { Loader2 } from 'lucide-react';
import { fadeVariants } from '../../motion/presets';

interface LoadingOverlayProps {
  open: boolean;
  label: string;
}

/**
 * Use ONLY for critical blocking operations (e.g., export/import/migration).
 * For regular data loading, prefer SkeletonLoader.
 */
export const LoadingOverlay: React.FC<LoadingOverlayProps> = ({ open, label }) => {
  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <m.div
          key="loading-overlay"
          variants={fadeVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          role="alert"
          aria-busy="true"
          className="fixed inset-0 flex items-center justify-center p-6"
          style={{
            zIndex: 'var(--z-modal)',
            background: 'rgba(15, 23, 42, 0.52)',
          }}
        >
          <div
            className="px-5 py-4 rounded-[var(--radius-lg)] flex items-center gap-3 border"
            style={{
              background: 'var(--bg-surface)',
              color: 'var(--text-primary)',
              borderColor: 'var(--border-subtle)',
              boxShadow: 'var(--shadow-lg)',
            }}
          >
            <Loader2
              className="w-5 h-5 animate-spin shrink-0"
              style={{ color: 'var(--brand-primary)' }}
              aria-hidden="true"
            />
            <span className="text-sm font-medium">{label}</span>
          </div>
        </m.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
