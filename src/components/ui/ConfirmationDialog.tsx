import React from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import { AppModal } from './AppModal';
import { AppButton } from './AppButton';

interface ConfirmationDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'default' | 'danger';
  loading?: boolean;
}

export const ConfirmationDialog: React.FC<ConfirmationDialogProps> = ({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Konfirmasi',
  cancelLabel = 'Batal',
  variant = 'default',
  loading = false,
}) => {
  const isDanger = variant === 'danger';

  return (
    <AppModal
      open={open}
      onClose={loading ? () => undefined : onClose}
      title={title}
      size="sm"
      footer={
        <div className="flex items-center justify-end gap-2">
          <AppButton variant="secondary" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </AppButton>
          <AppButton
            variant={isDanger ? 'danger' : 'primary'}
            onClick={onConfirm}
            loading={loading}
          >
            {confirmLabel}
          </AppButton>
        </div>
      }
    >
      <div className="flex items-start gap-3">
        <div
          className="w-9 h-9 rounded-[var(--radius-md)] flex items-center justify-center shrink-0 mt-0.5"
          style={{
            background: isDanger ? 'var(--status-danger-soft)' : 'var(--brand-primary-soft)',
            color: isDanger ? 'var(--status-danger)' : 'var(--brand-primary)',
          }}
        >
          {isDanger ? (
            <AlertTriangle className="w-[18px] h-[18px]" aria-hidden="true" />
          ) : (
            <Info className="w-[18px] h-[18px]" aria-hidden="true" />
          )}
        </div>
        <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          {description}
        </p>
      </div>
    </AppModal>
  );
};
