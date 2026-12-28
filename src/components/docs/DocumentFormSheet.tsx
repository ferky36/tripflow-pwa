import React, { useState } from 'react';
import { Upload } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { DocCategory, TravelDocument } from '../../types/models';
import { BottomSheet } from '../BottomSheet';
import { AppButton, FormField } from '../ui';

const DOC_CATS: DocCategory[] = ['Penerbangan', 'Hotel', 'Transport', 'Tiket Wisata', 'Lainnya'];

export interface DocumentSubmitPayload {
  title: string;
  category: DocCategory;
  bookingCode: string;
  subtitle: string;
  address?: string;
  file?: File | null;
}

interface DocumentFormSheetProps {
  open: boolean;
  editingDoc: TravelDocument | null;
  onClose: () => void;
  onSave: (payload: DocumentSubmitPayload) => Promise<void>;
}

export const DocumentFormSheet: React.FC<DocumentFormSheetProps> = ({
  open,
  editingDoc,
  onClose,
  onSave,
}) => {
  const { t, lang, showToast } = useApp();
  const [title, setTitle] = useState(editingDoc?.title ?? '');
  const [category, setCategory] = useState<DocCategory>(editingDoc?.category ?? 'Penerbangan');
  const [bookingCode, setBookingCode] = useState(
    editingDoc?.bookingCode && editingDoc.bookingCode !== '-' ? editingDoc.bookingCode : ''
  );
  const [subtitle, setSubtitle] = useState(
    editingDoc?.subtitle && editingDoc.subtitle !== '-' ? editingDoc.subtitle : ''
  );
  const [address, setAddress] = useState(editingDoc?.address ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (!picked) return;
    if (picked.size > 10 * 1024 * 1024) {
      showToast(lang === 'id' ? 'Ukuran file maksimal 10 MB' : 'Max file size is 10 MB', 'warning');
      return;
    }
    setFile(picked);
    if (!title.trim()) setTitle(picked.name.replace(/\.[^.]+$/, ''));
  };

  const handleSubmit = async () => {
    const clean = title.trim();
    if (!clean) {
      showToast(lang === 'id' ? 'Isi judul dokumen dulu' : 'Enter document title', 'warning');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        title: clean,
        category,
        bookingCode: bookingCode.trim().toUpperCase() || '-',
        subtitle: subtitle.trim() || '-',
        address: address.trim() || undefined,
        file,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={editingDoc ? t('editDocument') : t('uploadTicket').replace('+ ', '')}
      footer={
        <AppButton fullWidth loading={saving} onClick={handleSubmit}>
          {editingDoc ? t('updateDocument') : t('saveToVault')}
        </AppButton>
      }
    >
      <div className="space-y-3.5 pt-1">
        <label
          className="rounded-[var(--radius-lg)] border-2 border-dashed p-4 flex flex-col items-center justify-center text-center cursor-pointer transition-opacity hover:opacity-90"
          style={{ borderColor: 'var(--brand-primary)', background: 'var(--brand-primary-soft)' }}
        >
          <Upload className="w-5 h-5 mb-1.5" style={{ color: 'var(--brand-primary)' }} />
          <span className="text-xs font-bold" style={{ color: 'var(--brand-primary)' }}>
            {file
              ? file.name
              : editingDoc?.fileName
              ? `${t('replaceFile')} (${editingDoc.fileName})`
              : lang === 'id'
              ? 'Pilih Foto / PDF Tiket (Maks 10 MB)'
              : 'Select Ticket Photo / PDF (Max 10 MB)'}
          </span>
          <input
            type="file"
            accept="image/*,application/pdf"
            className="hidden"
            onChange={handleFilePick}
          />
        </label>

        <FormField label={t('docTitle')} required>
          <input
            type="text"
            className="field-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('docTitlePlaceholder')}
          />
        </FormField>

        <div className="grid grid-cols-2 gap-3">
          <FormField label={t('category')}>
            <div className="select-wrap">
              <select
                className="field-select"
                value={category}
                onChange={(e) => setCategory(e.target.value as DocCategory)}
              >
                {DOC_CATS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </FormField>
          <FormField label={t('bookingCode')}>
            <input
              type="text"
              className="field-input font-mono"
              value={bookingCode}
              onChange={(e) => setBookingCode(e.target.value)}
              placeholder={t('bookingCodePlaceholder')}
            />
          </FormField>
        </div>

        <FormField label={t('docSubtitle')}>
          <input
            type="text"
            className="field-input"
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            placeholder={t('docSubtitlePlaceholder')}
          />
        </FormField>

        <FormField label={t('docAddress')}>
          <input
            type="text"
            className="field-input"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder={t('docAddressPlaceholder')}
          />
        </FormField>
      </div>
    </BottomSheet>
  );
};
