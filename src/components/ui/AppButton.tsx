import React from 'react';
import { m, type HTMLMotionProps } from 'motion/react';
import { Loader2 } from 'lucide-react';
import { MOTION_DURATION } from '../../motion/presets';

export type AppButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type AppButtonSize = 'sm' | 'md' | 'lg';

export interface AppButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  variant?: AppButtonVariant;
  size?: AppButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  children: React.ReactNode;
}

const SIZE_CLASSES: Record<AppButtonSize, string> = {
  sm: 'min-h-[36px] px-3 text-xs rounded-[var(--radius-sm)] gap-1.5',
  md: 'min-h-[44px] px-4 text-sm rounded-[var(--radius-md)] gap-2',
  lg: 'min-h-[48px] px-5 text-sm rounded-[var(--radius-md)] gap-2',
};

const VARIANT_STYLES: Record<AppButtonVariant, React.CSSProperties> = {
  primary: {
    background: 'var(--brand-primary)',
    color: 'var(--brand-on-primary)',
    border: '1px solid transparent',
  },
  secondary: {
    background: 'var(--bg-subtle)',
    color: 'var(--text-primary)',
    border: '1px solid var(--border-subtle)',
  },
  ghost: {
    background: 'transparent',
    color: 'var(--text-secondary)',
    border: '1px solid transparent',
  },
  danger: {
    background: 'var(--status-danger)',
    color: '#FFFFFF',
    border: '1px solid transparent',
  },
};

export const AppButton: React.FC<AppButtonProps> = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  fullWidth = false,
  leftIcon,
  rightIcon,
  children,
  className = '',
  style,
  type = 'button',
  ...props
}) => {
  const isDisabled = disabled || loading;

  return (
    <m.button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      whileTap={isDisabled ? undefined : { scale: 0.97 }}
      transition={{ duration: MOTION_DURATION.micro }}
      className={`inline-flex items-center justify-center min-w-0 max-w-full font-semibold cursor-pointer select-none transition-opacity focus-ring-visible disabled:opacity-55 disabled:cursor-not-allowed ${
        SIZE_CLASSES[size]
      } ${fullWidth ? 'w-full' : ''} ${className}`}
      style={{ ...VARIANT_STYLES[variant], ...style }}
      {...props}
    >
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
      ) : (
        leftIcon && <span className="inline-flex shrink-0">{leftIcon}</span>
      )}
      <span className="truncate">{children}</span>
      {!loading && rightIcon && <span className="inline-flex shrink-0">{rightIcon}</span>}
    </m.button>
  );
};
