import React from 'react';
import { m, type HTMLMotionProps } from 'motion/react';
import { MOTION_DURATION } from '../../motion/presets';

export type IconButtonVariant = 'ghost' | 'surface' | 'primary' | 'danger';
export type IconButtonSize = 'sm' | 'md' | 'lg';

interface IconButtonProps extends Omit<HTMLMotionProps<'button'>, 'aria-label' | 'children'> {
  'aria-label': string;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  children: React.ReactNode;
}

const SIZE_CLASSES: Record<IconButtonSize, string> = {
  sm: 'w-9 h-9 min-w-[36px] min-h-[36px]',
  md: 'w-11 h-11 min-w-[44px] min-h-[44px]',
  lg: 'w-12 h-12 min-w-[48px] min-h-[48px]',
};

const VARIANT_STYLES: Record<IconButtonVariant, React.CSSProperties> = {
  ghost: {
    background: 'transparent',
    color: 'var(--text-secondary)',
  },
  surface: {
    background: 'var(--bg-subtle)',
    color: 'var(--text-secondary)',
    border: '1px solid var(--border-subtle)',
  },
  primary: {
    background: 'var(--brand-primary-soft)',
    color: 'var(--brand-primary)',
  },
  danger: {
    background: 'var(--status-danger-soft)',
    color: 'var(--status-danger)',
  },
};

export const IconButton: React.FC<IconButtonProps> = ({
  variant = 'surface',
  size = 'md',
  disabled = false,
  className = '',
  style,
  type = 'button',
  children,
  ...props
}) => {
  return (
    <m.button
      type={type}
      disabled={disabled}
      whileTap={disabled ? undefined : { scale: 0.94 }}
      transition={{ duration: MOTION_DURATION.micro }}
      className={`inline-flex items-center justify-center rounded-[var(--radius-md)] shrink-0 cursor-pointer transition-opacity hover:opacity-85 focus-ring-visible disabled:opacity-50 disabled:cursor-not-allowed ${SIZE_CLASSES[size]} ${className}`}
      style={{ ...VARIANT_STYLES[variant], ...style }}
      {...props}
    >
      {children}
    </m.button>
  );
};
