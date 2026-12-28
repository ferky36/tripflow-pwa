import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, m } from 'motion/react';
import { X } from 'lucide-react';
import { useModalBackHandler } from '../../hooks/useModalBackHandler';
import { fadeVariants, modalScaleVariants } from '../../motion/presets';
import { lockBodyScroll, unlockBodyScroll } from '../../utils/scrollLock';

export type AppModalSize = 'sm' | 'md' | 'lg';

interface AppModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  size?: AppModalSize;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

const SIZE_CLASSES: Record<AppModalSize, string> = {
  sm: 'max-w-[360px]',
  md: 'max-w-[440px]',
  lg: 'max-w-[560px]',
};

export const AppModal: React.FC<AppModalProps> = ({
  open,
  onClose,
  title,
  size = 'md',
  footer,
  children,
}) => {
  useModalBackHandler(open, onClose);

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    lockBodyScroll();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      unlockBodyScroll();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <m.div
          key="app-modal-backdrop"
          variants={fadeVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="fixed inset-0 flex items-center justify-center p-4"
          style={{
            zIndex: 'var(--z-modal)',
            background: 'rgba(15, 23, 42, 0.52)',
          }}
        >
          <m.div
            key="app-modal-panel"
            variants={modalScaleVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className={`w-full max-h-[88dvh] flex flex-col overflow-hidden rounded-[var(--radius-xl)] border ${SIZE_CLASSES[size]}`}
            style={{
              background: 'var(--bg-surface)',
              color: 'var(--text-primary)',
              borderColor: 'var(--border-subtle)',
              boxShadow: 'var(--shadow-lg)',
            }}
          >
            <div className="px-5 pt-4 pb-3 flex items-center justify-between gap-3 shrink-0">
              <h3 className="text-base font-semibold truncate">{title}</h3>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-opacity hover:opacity-80 active:scale-95 focus-ring-visible"
                style={{
                  background: 'var(--bg-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 pb-5 overflow-y-auto overscroll-contain flex-1">
              {children}
            </div>

            {footer && (
              <div
                className="px-5 py-3.5 border-t shrink-0"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                {footer}
              </div>
            )}
          </m.div>
        </m.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
