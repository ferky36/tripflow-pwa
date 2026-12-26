import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  open,
  onClose,
  title,
  footer,
  children,
}) => {
  const [mounted, setMounted] = useState(open);
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      document.body.style.overflow = 'hidden';
      const raf = requestAnimationFrame(() => {
        requestAnimationFrame(() => setActive(true));
      });
      return () => cancelAnimationFrame(raf);
    } else {
      setActive(false);
      document.body.style.overflow = '';
      const timer = window.setTimeout(() => setMounted(false), 350);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!mounted) return null;

  return (
    <div
      className={`sheet-backdrop ${active ? 'sheet-open' : ''}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="sheet-panel">
        <div className="pt-3 pb-2.5 px-5 flex flex-col items-center shrink-0">
          <div
            className="w-10 h-1 rounded-full mb-3"
            style={{ background: 'var(--app-border)' }}
          />
          <div className="w-full flex items-center justify-between gap-3">
            <h3 className="text-base font-bold truncate" style={{ color: 'var(--app-text)' }}>
              {title}
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition hover:opacity-80"
              style={{ background: 'var(--app-surface-2)', color: 'var(--app-text-2)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="sheet-body">{children}</div>

        {footer && <div className="sheet-footer">{footer}</div>}
      </div>
    </div>
  );
};
