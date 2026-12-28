import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, animate, m, useMotionValue } from 'motion/react';
import { X } from 'lucide-react';
import { useModalBackHandler } from '../hooks/useModalBackHandler';
import { fadeVariants, MOTION_EASE, slideUpSheetVariants } from '../motion/presets';
import { SAFE_AREA_BOTTOM } from '../platform/safeArea';
import { lockBodyScroll, unlockBodyScroll } from '../utils/scrollLock';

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
  useModalBackHandler(open, onClose);

  const dragY = useMotionValue(0);
  const dragState = useRef<{
    active: boolean;
    pointerId: number;
    startY: number;
    startTime: number;
    currentDy: number;
  }>({ active: false, pointerId: -1, startY: 0, startTime: 0, currentDy: 0 });

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    dragY.set(0);
    lockBodyScroll();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      unlockBodyScroll();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, dragY]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragState.current = {
      active: true,
      pointerId: e.pointerId,
      startY: e.clientY,
      startTime: performance.now(),
      currentDy: 0,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragState.current;
    if (!st.active || st.pointerId !== e.pointerId) return;

    const dy = Math.max(0, e.clientY - st.startY);
    st.currentDy = dy;
    dragY.set(dy);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragState.current;
    if (!st.active || st.pointerId !== e.pointerId) return;

    st.active = false;
    const elapsed = Math.max(1, performance.now() - st.startTime);
    const velocity = st.currentDy / elapsed;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (st.currentDy > 85 || (st.currentDy > 30 && velocity > 0.45)) {
      // Motion exit seamlessly continues downward from current dragY without jumping back to 0
      onClose();
    } else {
      animate(dragY, 0, { duration: 0.16, ease: MOTION_EASE.standard });
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <m.div
          key="bottom-sheet-backdrop"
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
          className="fixed inset-0 flex flex-col justify-end md:justify-center items-center md:p-4"
          style={{
            zIndex: 'var(--z-sheet)',
            background: 'rgba(15, 23, 42, 0.52)',
          }}
        >
          <m.div
            key="bottom-sheet-panel"
            variants={slideUpSheetVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="w-full max-w-[480px] md:max-w-[520px] max-h-[88dvh] flex flex-col overflow-hidden rounded-t-[var(--radius-xl)] md:rounded-[var(--radius-xl)] border-t md:border"
            style={{
              y: dragY,
              background: 'var(--bg-surface)',
              color: 'var(--text-primary)',
              borderColor: 'var(--border-subtle)',
              boxShadow: 'var(--shadow-md)',
            }}
          >
            {/* Draggable Grab Handle & Header */}
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishDrag}
              onPointerCancel={finishDrag}
              className="pt-3 pb-2.5 px-5 flex flex-col items-center shrink-0 touch-none select-none cursor-grab active:cursor-grabbing"
            >
              <div
                className="w-10 h-1.5 rounded-full mb-3"
                style={{ background: 'var(--border-strong)' }}
              />
              <div className="w-full flex items-center justify-between gap-3">
                <h3
                  className="text-base font-semibold truncate"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {title}
                </h3>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="w-9 h-9 min-w-[36px] rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-opacity hover:opacity-80 active:scale-95 focus-ring-visible"
                  style={{
                    background: 'var(--bg-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto overscroll-contain px-5 pt-1 pb-5">
              {children}
            </div>

            {/* Footer with Safe Area */}
            {footer && (
              <div
                className="px-5 pt-3 border-t shrink-0"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-surface)',
                  paddingBottom: `calc(var(--space-4) + ${SAFE_AREA_BOTTOM})`,
                }}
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
