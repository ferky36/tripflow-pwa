import React from 'react';
import { m } from 'motion/react';
import { MOTION_EASE } from '../motion/presets';

interface WelcomeMotionGraphicProps {
  destinationLabel?: string;
}

/**
 * Warm, lightweight 60fps SVG vector motion graphic for Welcome Onboarding.
 * Uses pure SVG gradients, transform, opacity, and pathLength (zero CSS blur filters).
 */
export const WelcomeMotionGraphic: React.FC<WelcomeMotionGraphicProps> = ({
  destinationLabel,
}) => {
  const pillText = destinationLabel?.trim() || 'TripFlow';

  return (
    <div
      className="w-full rounded-[var(--radius-xl)] border overflow-hidden"
      style={{
        background: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
        boxShadow: 'var(--shadow-sm)',
      }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 340 132"
        className="w-full h-[126px] block"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="tfSkyGrad" x1="0" y1="0" x2="340" y2="132" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--brand-primary)" stopOpacity="0.10" />
            <stop offset="55%" stopColor="var(--bg-surface)" stopOpacity="0.02" />
            <stop offset="100%" stopColor="var(--accent-primary)" stopOpacity="0.10" />
          </linearGradient>
          <linearGradient id="tfSunGrad" x1="255" y1="18" x2="295" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--accent-primary)" stopOpacity="0.30" />
            <stop offset="100%" stopColor="var(--accent-primary)" stopOpacity="0.06" />
          </linearGradient>
        </defs>

        {/* Soft ambient sky wash */}
        <rect width="340" height="132" fill="url(#tfSkyGrad)" />

        {/* Warm sun */}
        <m.circle
          cx="276"
          cy="38"
          r="20"
          fill="url(#tfSunGrad)"
          initial={{ scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.55, ease: MOTION_EASE.standard }}
          style={{ transformOrigin: '276px 38px' }}
        />
        <circle cx="276" cy="38" r="9" fill="var(--accent-primary)" fillOpacity="0.22" />

        {/* Subtle drifting clouds */}
        <m.g
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 0.75, x: 0 }}
          transition={{ duration: 0.7, ease: MOTION_EASE.standard }}
        >
          <rect x="34" y="24" width="38" height="10" rx="5" fill="var(--bg-surface)" />
          <rect x="46" y="19" width="20" height="9" rx="4.5" fill="var(--bg-surface)" />
        </m.g>
        <m.g
          initial={{ opacity: 0, x: 8 }}
          animate={{ opacity: 0.7, x: 0 }}
          transition={{ duration: 0.75, delay: 0.1, ease: MOTION_EASE.standard }}
        >
          <rect x="196" y="20" width="34" height="9" rx="4.5" fill="var(--bg-surface)" />
        </m.g>

        {/* Horizon line */}
        <line
          x1="18"
          y1="108"
          x2="322"
          y2="108"
          stroke="var(--border-subtle)"
          strokeWidth="1"
          strokeDasharray="3 4"
        />

        {/* Layered mountain & coastal silhouettes */}
        <m.path
          d="M18 108 L64 66 L100 92 L130 72 L166 108 Z"
          fill="var(--brand-primary-soft)"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: MOTION_EASE.standard }}
        />
        <m.path
          d="M192 108 L236 68 L266 90 L292 74 L322 108 Z"
          fill="var(--bg-subtle)"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.08, ease: MOTION_EASE.standard }}
        />

        {/* Animated route arc */}
        <m.path
          d="M58 92 C 120 22, 222 22, 282 88"
          stroke="var(--brand-primary)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeDasharray="5 6"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.85, delay: 0.14, ease: MOTION_EASE.standard }}
        />

        {/* Origin pin */}
        <m.g
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.3, delay: 0.1, ease: MOTION_EASE.standard }}
          style={{ transformOrigin: '58px 92px' }}
        >
          <circle cx="58" cy="92" r="7.5" fill="var(--brand-primary-soft)" />
          <circle cx="58" cy="92" r="3.8" fill="var(--brand-primary)" />
        </m.g>

        {/* Destination pin */}
        <m.g
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.35, delay: 0.52, ease: MOTION_EASE.standard }}
          style={{ transformOrigin: '282px 88px' }}
        >
          <circle cx="282" cy="88" r="10" fill="var(--accent-soft)" />
          <circle cx="282" cy="88" r="4.8" fill="var(--accent-primary)" />
        </m.g>

        {/* Gliding paper plane */}
        <m.g
          initial={{ opacity: 0, x: -24, y: 10 }}
          animate={{ opacity: 1, x: 0, y: 0 }}
          transition={{ duration: 0.72, delay: 0.24, ease: MOTION_EASE.standard }}
        >
          <path d="M160 35 L182 40 L166 47 L164 41 Z" fill="var(--brand-primary)" />
          <path
            d="M166 47 L170 42 L182 40"
            stroke="var(--brand-on-primary)"
            strokeWidth="1"
            strokeLinecap="round"
          />
        </m.g>

        {/* Dynamic live destination pill */}
        <m.g
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.42, ease: MOTION_EASE.standard }}
        >
          <rect
            x="108"
            y="78"
            width="124"
            height="24"
            rx="12"
            fill="var(--bg-surface-elevated)"
            stroke="var(--border-subtle)"
            strokeWidth="1"
          />
          <circle cx="122" cy="90" r="3.5" fill="var(--brand-primary)" />
          <text
            x="132"
            y="94"
            fill="var(--text-primary)"
            fontSize="11"
            fontWeight="700"
            fontFamily="var(--font-sans)"
          >
            {pillText.length > 14 ? `${pillText.slice(0, 13)}…` : pillText}
          </text>
        </m.g>
      </svg>
    </div>
  );
};
