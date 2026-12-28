import React from 'react';

export type SkeletonVariant = 'text' | 'card' | 'list-item' | 'circle' | 'rect';

interface SkeletonLoaderProps {
  variant?: SkeletonVariant;
  count?: number;
  className?: string;
}

export const SkeletonLoader: React.FC<SkeletonLoaderProps> = ({
  variant = 'card',
  count = 1,
  className = '',
}) => {
  const items = Array.from({ length: count });

  return (
    <div className={`space-y-2.5 ${className}`} aria-hidden="true">
      {items.map((_, idx) => {
        if (variant === 'text') {
          return (
            <div key={idx} className="space-y-2">
              <div className="skeleton-shimmer h-3.5 w-3/4 rounded-md" />
              <div className="skeleton-shimmer h-3 w-1/2 rounded-md" />
            </div>
          );
        }
        if (variant === 'circle') {
          return <div key={idx} className="skeleton-shimmer w-10 h-10 rounded-full shrink-0" />;
        }
        if (variant === 'rect') {
          return <div key={idx} className="skeleton-shimmer h-24 w-full rounded-[var(--radius-md)]" />;
        }
        if (variant === 'list-item') {
          return (
            <div
              key={idx}
              className="p-3.5 rounded-[var(--radius-lg)] border flex items-center gap-3"
              style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="skeleton-shimmer w-10 h-10 rounded-[var(--radius-md)] shrink-0" />
              <div className="flex-1 space-y-2 min-w-0">
                <div className="skeleton-shimmer h-3.5 w-2/3 rounded-md" />
                <div className="skeleton-shimmer h-3 w-1/2 rounded-md" />
              </div>
              <div className="skeleton-shimmer h-5 w-14 rounded-md shrink-0" />
            </div>
          );
        }
        return (
          <div
            key={idx}
            className="p-4 rounded-[var(--radius-lg)] border space-y-3"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="skeleton-shimmer h-4 w-1/2 rounded-md" />
              <div className="skeleton-shimmer h-4 w-16 rounded-md" />
            </div>
            <div className="skeleton-shimmer h-3 w-5/6 rounded-md" />
            <div className="skeleton-shimmer h-3 w-2/3 rounded-md" />
          </div>
        );
      })}
    </div>
  );
};
