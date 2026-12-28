import React, { useState } from 'react';
import { Maximize2, Minimize2, Send } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { AppButton, AppModal, CopyButton } from '../ui';

interface WhatsAppBillPreviewModalProps {
  open: boolean;
  initialText: string;
  onClose: () => void;
}

export const WhatsAppBillPreviewModal: React.FC<WhatsAppBillPreviewModalProps> = ({
  open,
  initialText,
  onClose,
}) => {
  const { t, lang, showToast } = useApp();
  const [message, setMessage] = useState(initialText);
  const [expanded, setExpanded] = useState(false);

  const handleSendWhatsApp = () => {
    const clean = message.trim();
    if (!clean) return;
    window.open(`https://wa.me/?text=${encodeURIComponent(clean)}`, '_blank', 'noopener');
  };

  return (
    <AppModal
      open={open}
      onClose={onClose}
      title={t('waPreviewTitle')}
      size={expanded ? 'lg' : 'md'}
      footer={
        <div className="flex items-center justify-between gap-2">
          <CopyButton
            value={message}
            label={t('copyCode')}
            copiedLabel={t('copied')}
            onCopied={() =>
              showToast(lang === 'id' ? 'Pesan disalin!' : 'Message copied!', 'success')
            }
          />
          <AppButton
            leftIcon={<Send className="w-3.5 h-3.5" />}
            onClick={handleSendWhatsApp}
          >
            {t('sendWhatsApp')}
          </AppButton>
        </div>
      }
    >
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
            {lang === 'id'
              ? 'Edit pesan sebelum dikirim ke grup:'
              : 'Edit message before sending:'}
          </span>
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="text-xs font-semibold inline-flex items-center gap-1 cursor-pointer hover:opacity-80"
            style={{ color: 'var(--brand-primary)' }}
          >
            {expanded ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span>{lang === 'id' ? 'Kecilkan' : 'Minimize'}</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span>{lang === 'id' ? 'Perbesar' : 'Expand'}</span>
              </>
            )}
          </button>
        </div>

        <textarea
          className="field-textarea w-full text-sm leading-relaxed"
          style={{ minHeight: expanded ? '300px' : '180px' }}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
      </div>
    </AppModal>
  );
};
