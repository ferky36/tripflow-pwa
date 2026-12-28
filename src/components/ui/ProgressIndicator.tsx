import React from 'react';
import { Loader2 } from 'lucide-react';

interface ProgressIndicatorProps {
  variant?: 'linear' | 'circular';
  value?: number; // 0-100 determinate; omit for indeterminate
  label?: string;
  className?: string;
}

export const ProgressIndicator: React.FC<ProgressIndicatorProps> = ({
  variant = 'linear',
  value,
  label,
  className = '',
}) => {
  const clamped = typeof value === 'number' ? Math.max(0, Math.min(100, value)) : undefined;

  if (variant === 'circular') {
    return (
      <span
        role="progressbar"
        aria-label={label ?? 'Memuat'}
        aria-valuenow={clamped}
        className={`inline-flex items-center gap-2 ${className}`}
        style={{ color: 'var(--brand-primary)' }}
      >
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
        {label && (
          <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            {label}
          </span>
        )}
      </span>
    );
  }

  return (
    <div
      role="progressbar"
      aria-label={label ?? 'Progres'}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
      className={`w-full h-1.5 rounded-full overflow-hidden ${className}`}
      style={{ background: 'var(--bg-subtle)' }}
    >
      <div
        className={`h-full rounded-full transition-transform duration-300 ease-out ${
          clamped === undefined ? 'skeleton-shimmer w-full' : ''
        }`}
        style={{
          background: clamped === undefined ? undefined : 'var(--brand-primary)',
          width: clamped === undefined ? '100%' : '100%',
          transformOrigin: 'left center',
          transform: clamped === undefined ? undefined : `scaleX(${clamped / 100})`,
        }}
      />
    </div>
  );
};
