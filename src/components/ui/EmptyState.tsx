import React from 'react';
import { AppButton } from './AppButton';

interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

/**
 * Quiet, human-crafted empty state (no concentric decorative rings).
 */
export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  icon,
  actionLabel,
  onAction,
  className = '',
}) => {
  return (
    <div
      className={`py-10 px-6 flex flex-col items-center text-center rounded-[var(--radius-lg)] border border-dashed ${className}`}
      style={{
        background: 'var(--bg-surface)',
        borderColor: 'var(--border-strong)',
      }}
    >
      {icon && (
        <div className="mb-3" style={{ color: 'var(--text-muted)' }} aria-hidden="true">
          {icon}
        </div>
      )}
      <h4 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
        {title}
      </h4>
      {description && (
        <p
          className="text-xs leading-relaxed mt-1 max-w-[260px]"
          style={{ color: 'var(--text-muted)' }}
        >
          {description}
        </p>
      )}
      {actionLabel && onAction && (
        <AppButton size="sm" onClick={onAction} className="mt-4">
          {actionLabel}
        </AppButton>
      )}
    </div>
  );
};
