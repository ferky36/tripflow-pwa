import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { triggerHapticLight } from '../platform/safeArea';
import { isBodyScrollLocked } from '../utils/scrollLock';

interface PullToRefreshProps {
  onRefresh: () => Promise<void> | void;
  labelPull: string;
  labelRelease: string;
  labelRefreshing: string;
  children: React.ReactNode;
}

const PULL_THRESHOLD = 58;
const MAX_PULL = 86;

export const PullToRefresh: React.FC<PullToRefreshProps> = ({
  onRefresh,
  labelPull,
  labelRelease,
  labelRefreshing,
  children,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const stateRef = useRef({
    tracking: false,
    startX: 0,
    startY: 0,
    pull: 0,
    refreshing: false,
  });

  useEffect(() => {
    stateRef.current.refreshing = refreshing;
  }, [refreshing]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const onTouchStart = (e: TouchEvent) => {
      if (stateRef.current.refreshing || isBodyScrollLocked()) return;
      if (e.touches.length !== 1) return;
      if (window.scrollY > 2) return;

      const target = e.target as HTMLElement | null;
      if (target?.closest('.leaflet-container, input, textarea, select')) return;

      stateRef.current.tracking = true;
      stateRef.current.startX = e.touches[0].clientX;
      stateRef.current.startY = e.touches[0].clientY;
      stateRef.current.pull = 0;
    };

    const onTouchMove = (e: TouchEvent) => {
      const st = stateRef.current;
      if (!st.tracking || st.refreshing) return;

      if (window.scrollY > 2) {
        st.tracking = false;
        if (st.pull !== 0) {
          st.pull = 0;
          setPullDistance(0);
        }
        return;
      }

      const dx = e.touches[0].clientX - st.startX;
      const dy = e.touches[0].clientY - st.startY;

      // Ignore upward scroll or horizontal swipe so native scroll is never blocked
      if (dy <= 0 || Math.abs(dx) > dy * 0.85) {
        if (st.pull === 0) st.tracking = false;
        return;
      }

      const damped = Math.min(MAX_PULL, Math.round(dy * 0.45));
      if (damped > 6) {
        st.pull = damped;
        setPullDistance(damped);
      }
    };

    const onTouchEnd = () => {
      const st = stateRef.current;
      if (!st.tracking) return;
      st.tracking = false;

      if (st.pull >= PULL_THRESHOLD && !st.refreshing) {
        st.pull = 0;
        setRefreshing(true);
        setPullDistance(48);
        triggerHapticLight();

        Promise.resolve(onRefresh())
          .catch(() => {})
          .finally(() => {
            window.setTimeout(() => {
              setRefreshing(false);
              setPullDistance(0);
            }, 420);
          });
      } else {
        st.pull = 0;
        setPullDistance(0);
      }
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: true });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [onRefresh]);

  const visible = pullDistance > 8 || refreshing;
  const readyToRelease = pullDistance >= PULL_THRESHOLD;

  return (
    <div ref={containerRef} className="relative flex-1 flex flex-col">
      {/* Floating Pull Indicator (GPU transform only, zero layout shift) */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed left-1/2 -translate-x-1/2 flex items-center gap-2 px-3.5 py-2 rounded-full border text-xs font-semibold transition-opacity duration-150"
        style={{
          top: 'calc(64px + env(safe-area-inset-top, 0px))',
          zIndex: 'var(--z-sticky)',
          background: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          color: readyToRelease || refreshing ? 'var(--brand-primary)' : 'var(--text-secondary)',
          boxShadow: 'var(--shadow-md)',
          opacity: visible ? 1 : 0,
          transform: `translate3d(0, ${Math.min(28, pullDistance * 0.45)}px, 0)`,
        }}
      >
        <RefreshCw
          className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
          style={{
            transform: refreshing ? undefined : `rotate(${Math.min(180, pullDistance * 3)}deg)`,
          }}
        />
        <span>
          {refreshing ? labelRefreshing : readyToRelease ? labelRelease : labelPull}
        </span>
      </div>

      {children}
    </div>
  );
};
