import React from 'react';
import { AlertCircle, RefreshCw, WifiOff } from 'lucide-react';
import { AppButton } from './AppButton';

interface ErrorStateProps {
  title: string;
  description?: string;
  isOffline?: boolean;
  retryLabel?: string;
  onRetry?: () => void;
  className?: string;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title,
  description,
  isOffline = false,
  retryLabel = 'Coba Lagi',
  onRetry,
  className = '',
}) => {
  return (
    <div
      role="alert"
      className={`py-8 px-6 flex flex-col items-center text-center rounded-[var(--radius-lg)] border ${className}`}
      style={{
        background: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div
        className="w-10 h-10 rounded-[var(--radius-md)] flex items-center justify-center mb-3"
        style={{
          background: isOffline ? 'var(--status-warning-soft)' : 'var(--status-danger-soft)',
          color: isOffline ? 'var(--status-warning)' : 'var(--status-danger)',
        }}
        aria-hidden="true"
      >
        {isOffline ? <WifiOff className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
      </div>
      <h4 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
        {title}
      </h4>
      {description && (
        <p
          className="text-xs leading-relaxed mt-1 max-w-[280px]"
          style={{ color: 'var(--text-secondary)' }}
        >
          {description}
        </p>
      )}
      {onRetry && (
        <AppButton
          variant="secondary"
          size="sm"
          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          onClick={onRetry}
          className="mt-4"
        >
          {retryLabel}
        </AppButton>
      )}
    </div>
  );
};
