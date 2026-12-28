import React from 'react';
import { m } from 'motion/react';
import { MOTION_EASE } from '../../motion/presets';
import { triggerHapticLight } from '../../platform/safeArea';

interface AnimatedCheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  'aria-label': string;
  disabled?: boolean;
}

export const AnimatedCheckbox: React.FC<AnimatedCheckboxProps> = ({
  checked,
  onChange,
  'aria-label': ariaLabel,
  disabled = false,
}) => {
  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (disabled) return;
    triggerHapticLight();
    onChange(!checked);
  };

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={handleToggle}
      className="w-5 h-5 rounded-[6px] flex items-center justify-center shrink-0 cursor-pointer transition-colors duration-150 focus-ring-visible disabled:opacity-50"
      style={{
        background: checked ? 'var(--brand-primary)' : 'transparent',
        border: `1.5px solid ${checked ? 'var(--brand-primary)' : 'var(--border-strong)'}`,
        color: 'var(--brand-on-primary)',
      }}
    >
      <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" aria-hidden="true">
        <m.path
          d="M5 12.5L10 17.5L19 7"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={false}
          animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
          transition={{ duration: 0.18, ease: MOTION_EASE.standard }}
        />
      </svg>
    </button>
  );
};
