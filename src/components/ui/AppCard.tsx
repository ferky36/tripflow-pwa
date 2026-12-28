import React from 'react';

export type AppCardVariant = 'elevated' | 'outlined' | 'subtle' | 'glass';
export type AppCardPadding = 'none' | 'sm' | 'md' | 'lg';

interface AppCardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: AppCardVariant;
  padding?: AppCardPadding;
  interactive?: boolean;
  children: React.ReactNode;
}

const PADDING_CLASSES: Record<AppCardPadding, string> = {
  none: 'p-0',
  sm: 'p-3',
  md: 'p-4',
  lg: 'p-5',
};

const VARIANT_STYLES: Record<AppCardVariant, React.CSSProperties> = {
  elevated: {
    background: 'var(--bg-surface)',
    border: '1px solid var(--border-subtle)',
    boxShadow: 'var(--shadow-sm)',
  },
  outlined: {
    background: 'var(--bg-surface)',
    border: '1px solid var(--border-subtle)',
  },
  subtle: {
    background: 'var(--bg-subtle)',
    border: '1px solid transparent',
  },
  glass: {
    border: '1px solid var(--glass-border)',
  },
};

export const AppCard: React.FC<AppCardProps> = ({
  variant = 'outlined',
  padding = 'md',
  interactive = false,
  className = '',
  style,
  children,
  ...props
}) => {
  return (
    <div
      className={`rounded-[var(--radius-lg)] transition-transform duration-150 ${
        variant === 'glass' ? 'surface-glass' : ''
      } ${interactive ? 'cursor-pointer active:scale-[0.99]' : ''} ${
        PADDING_CLASSES[padding]
      } ${className}`}
      style={{ ...VARIANT_STYLES[variant], ...style }}
      {...props}
    >
      {children}
    </div>
  );
};
