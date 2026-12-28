import React, { useEffect, useMemo } from 'react';
import { FileText, MapPin, Pencil, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { TravelDocument } from '../../types/models';
import { BottomSheet } from '../BottomSheet';
import { AppButton, CopyButton } from '../ui';

interface DocumentPreviewSheetProps {
  doc: TravelDocument | null;
  onClose: () => void;
  onEdit: (doc: TravelDocument) => void;
  onRequestDelete: (doc: TravelDocument) => void;
}

export const DocumentPreviewSheet: React.FC<DocumentPreviewSheetProps> = ({
  doc,
  onClose,
  onEdit,
  onRequestDelete,
}) => {
  const { t, lang, showToast } = useApp();

  const previewUrl = useMemo(() => {
    if (!doc?.fileBlob) return null;
    return URL.createObjectURL(doc.fileBlob);
  }, [doc]);

  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  return (
    <BottomSheet
      open={Boolean(doc)}
      onClose={onClose}
      title={doc?.title ?? ''}
      footer={
        doc ? (
          <div className="flex gap-2.5">
            <AppButton
              variant="secondary"
              className="flex-1"
              leftIcon={<Pencil className="w-3.5 h-3.5" />}
              onClick={() => onEdit(doc)}
            >
              {t('edit')}
            </AppButton>
            <AppButton
              variant="danger"
              className="flex-1"
              leftIcon={<Trash2 className="w-3.5 h-3.5" />}
              onClick={() => onRequestDelete(doc)}
            >
              {t('delete')}
            </AppButton>
          </div>
        ) : undefined
      }
    >
      {doc && (
        <div className="space-y-3.5 pt-1">
          <div
            className="rounded-[var(--radius-lg)] p-4 border space-y-3"
            style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {t('bookingCode')}
                </p>
                <p
                  className="text-xl font-extrabold font-mono tracking-wider"
                  style={{ color: 'var(--brand-primary)' }}
                >
                  {doc.bookingCode}
                </p>
              </div>
              {doc.bookingCode && doc.bookingCode !== '-' && (
                <CopyButton
                  value={doc.bookingCode}
                  label={t('copyCode')}
                  copiedLabel={t('copied')}
                  onCopied={() =>
                    showToast(
                      lang === 'id'
                        ? `Kode "${doc.bookingCode}" disalin!`
                        : `Code "${doc.bookingCode}" copied!`,
                      'success'
                    )
                  }
                />
              )}
            </div>

            <div
              className="text-xs space-y-1 pt-2 border-t"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <p className="font-semibold">{doc.subtitle}</p>
              {doc.address && (
                <p
                  className="flex items-center gap-1"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{doc.address}</span>
                </p>
              )}
            </div>
          </div>

          {previewUrl && doc.mimeType?.startsWith('image/') && (
            <img
              src={previewUrl}
              alt={doc.title}
              className="w-full rounded-[var(--radius-lg)] border object-contain max-h-[340px]"
              style={{ borderColor: 'var(--border-subtle)' }}
            />
          )}

          {previewUrl && doc.mimeType === 'application/pdf' && (
            <a
              href={previewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-11 rounded-[var(--radius-md)] text-xs font-bold text-white flex items-center justify-center gap-2"
              style={{ background: 'var(--brand-primary)' }}
            >
              <FileText className="w-4 h-4" />
              <span>{lang === 'id' ? 'Buka File PDF Offline' : 'Open Offline PDF'}</span>
            </a>
          )}
        </div>
      )}
    </BottomSheet>
  );
};
