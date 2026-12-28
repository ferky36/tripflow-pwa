import React from 'react';
import { m } from 'motion/react';
import { MOTION_EASE } from '../motion/presets';

/**
 * Lightweight 60fps SVG vector motion graphic for Welcome Onboarding.
 * Uses only GPU-friendly transform, opacity, and SVG pathLength (zero blur filters).
 */
export const WelcomeMotionGraphic: React.FC = () => {
  return (
    <div
      className="w-full rounded-[var(--radius-lg)] border overflow-hidden px-4 py-3"
      style={{
        background: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
      }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 320 112"
        className="w-full h-[104px] block"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Subtle horizon grid */}
        <line
          x1="16"
          y1="92"
          x2="304"
          y2="92"
          stroke="var(--border-subtle)"
          strokeWidth="1"
          strokeDasharray="3 4"
        />

        {/* Minimalist mountain & coastline silhouettes */}
        <m.path
          d="M24 92 L62 56 L92 78 L118 62 L148 92 Z"
          fill="var(--brand-primary-soft)"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: MOTION_EASE.standard }}
        />
        <m.path
          d="M190 92 L228 60 L254 78 L276 66 L300 92 Z"
          fill="var(--bg-subtle)"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.08, ease: MOTION_EASE.standard }}
        />

        {/* Animated route arc */}
        <m.path
          d="M52 78 C 110 18, 210 18, 268 74"
          stroke="var(--brand-primary)"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeDasharray="5 6"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.85, delay: 0.15, ease: MOTION_EASE.standard }}
        />

        {/* Origin pin */}
        <m.g
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.3, delay: 0.1, ease: MOTION_EASE.standard }}
          style={{ transformOrigin: '52px 78px' }}
        >
          <circle cx="52" cy="78" r="7" fill="var(--brand-primary-soft)" />
          <circle cx="52" cy="78" r="3.5" fill="var(--brand-primary)" />
        </m.g>

        {/* Destination pin */}
        <m.g
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.35, delay: 0.55, ease: MOTION_EASE.standard }}
          style={{ transformOrigin: '268px 74px' }}
        >
          <circle cx="268" cy="74" r="9" fill="var(--accent-soft)" />
          <circle cx="268" cy="74" r="4.5" fill="var(--accent-primary)" />
        </m.g>

        {/* Gliding paper plane icon at apex */}
        <m.g
          initial={{ opacity: 0, x: -24, y: 10 }}
          animate={{ opacity: 1, x: 0, y: 0 }}
          transition={{ duration: 0.75, delay: 0.25, ease: MOTION_EASE.standard }}
        >
          <path
            d="M150 30 L170 34 L156 41 L154 35 Z"
            fill="var(--brand-primary)"
          />
          <path
            d="M156 41 L160 36 L170 34"
            stroke="var(--brand-on-primary)"
            strokeWidth="1"
            strokeLinecap="round"
          />
        </m.g>

        {/* Floating travel badge pill (subtle) */}
        <m.g
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.45, ease: MOTION_EASE.standard }}
        >
          <rect
            x="114"
            y="64"
            width="92"
            height="20"
            rx="10"
            fill="var(--bg-surface-elevated)"
            stroke="var(--border-subtle)"
            strokeWidth="1"
          />
          <circle cx="126" cy="74" r="3" fill="var(--status-success)" />
          <rect x="134" y="71.5" width="32" height="5" rx="2.5" fill="var(--border-strong)" />
          <rect x="171" y="71.5" width="24" height="5" rx="2.5" fill="var(--brand-primary-soft)" />
        </m.g>
      </svg>
    </div>
  );
};
