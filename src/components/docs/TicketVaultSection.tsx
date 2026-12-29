import React, { useMemo, useState } from 'react';
import { m } from 'motion/react';
import {
  FileText,
  Hotel,
  Pencil,
  Plane,
  Plus,
  ShieldCheck,
  Ticket,
  Train,
} from 'lucide-react';
import { getStaggerTransition } from '../../motion/presets';
import { useApp } from '../../context/AppContext';
import type { DocCategory, TravelDocument } from '../../types/models';
import { AppButton, CopyButton, EmptyState, IconButton } from '../ui';

const DOC_CATEGORIES: DocCategory[] = [
  'Penerbangan',
  'Hotel',
  'Transport',
  'Tiket Wisata',
  'Lainnya',
];

function scrollChipToCenter(el: HTMLElement | null) {
  el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
}

function getDocCategoryIcon(category: DocCategory) {
  switch (category) {
    case 'Penerbangan':
      return <Plane className="w-4 h-4" aria-hidden="true" />;
    case 'Hotel':
      return <Hotel className="w-4 h-4" aria-hidden="true" />;
    case 'Transport':
      return <Train className="w-4 h-4" aria-hidden="true" />;
    case 'Tiket Wisata':
      return <Ticket className="w-4 h-4" aria-hidden="true" />;
    default:
      return <FileText className="w-4 h-4" aria-hidden="true" />;
  }
}

interface TicketVaultSectionProps {
  documents: TravelDocument[];
  onAddNew: () => void;
  onPreview: (doc: TravelDocument) => void;
  onEdit: (doc: TravelDocument) => void;
}

export const TicketVaultSection: React.FC<TicketVaultSectionProps> = ({
  documents,
  onAddNew,
  onPreview,
  onEdit,
}) => {
  const { t, lang, showToast } = useApp();
  const [filterCat, setFilterCat] = useState<DocCategory | 'all'>('all');

  const availableCategories = useMemo(
    () => DOC_CATEGORIES.filter((c) => documents.some((d) => d.category === c)),
    [documents]
  );

  const activeFilter: DocCategory | 'all' =
    filterCat === 'all' || availableCategories.includes(filterCat) ? filterCat : 'all';

  const filteredDocs = useMemo(
    () => (activeFilter === 'all' ? documents : documents.filter((d) => d.category === activeFilter)),
    [documents, activeFilter]
  );

  return (
    <div className="space-y-3.5">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
          <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: 'var(--brand-primary)' }} aria-hidden="true" />
          <span>{t('vaultSafeSubtitle')}</span>
        </div>
        {documents.length > 0 && (
          <AppButton size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={onAddNew}>
            {t('uploadTicket').replace('+ ', '')}
          </AppButton>
        )}
      </div>

      {/* Auto-center Category Filter Strip */}
      {documents.length > 0 && availableCategories.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          <button
            type="button"
            onClick={(e) => {
              setFilterCat('all');
              scrollChipToCenter(e.currentTarget);
            }}
            className="px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer transition-colors"
            style={{
              background: activeFilter === 'all' ? 'var(--brand-primary)' : 'var(--bg-subtle)',
              color: activeFilter === 'all' ? 'var(--brand-on-primary)' : 'var(--text-secondary)',
            }}
          >
            {t('allCategories')} ({documents.length})
          </button>
          {availableCategories.map((c) => {
            const count = documents.filter((d) => d.category === c).length;
            const active = activeFilter === c;
            return (
              <button
                key={c}
                type="button"
                onClick={(e) => {
                  setFilterCat(c);
                  scrollChipToCenter(e.currentTarget);
                }}
                className="px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer transition-colors"
                style={{
                  background: active ? 'var(--brand-primary)' : 'var(--bg-subtle)',
                  color: active ? 'var(--brand-on-primary)' : 'var(--text-secondary)',
                }}
              >
                {c} ({count})
              </button>
            );
          })}
        </div>
      )}

      {/* Documents List */}
      {documents.length === 0 ? (
        <EmptyState
          icon={<FileText className="w-7 h-7" />}
          title={lang === 'id' ? 'Belum ada tiket atau voucher' : 'No tickets saved yet'}
          description={
            lang === 'id'
              ? 'Simpan e-ticket, boarding pass, atau voucher hotel agar bisa dibuka cepat tanpa sinyal.'
              : 'Store e-tickets, boarding passes, or hotel vouchers for quick offline access.'
          }
          actionLabel={t('uploadTicket').replace('+ ', '')}
          onAction={onAddNew}
        />
      ) : filteredDocs.length === 0 ? (
        <EmptyState
          icon={<FileText className="w-6 h-6" />}
          title={t('noDocsInCategory')}
        />
      ) : (
        <div className="space-y-3">
          {filteredDocs.map((doc, idx) => {
            const hasValidCode = Boolean(doc.bookingCode && doc.bookingCode !== '-');
            return (
              <m.div
                key={`${activeFilter}-${doc.id}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={getStaggerTransition(idx)}
                onClick={() => onPreview(doc)}
                className="rounded-[var(--radius-lg)] p-4 border cursor-pointer transition-colors"
                style={{
                  background: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  boxShadow: 'var(--shadow-sm)',
                }}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className="w-10 h-10 rounded-[var(--radius-md)] flex items-center justify-center shrink-0"
                      style={{
                        background: 'var(--brand-primary-soft)',
                        color: 'var(--brand-primary)',
                      }}
                    >
                      {getDocCategoryIcon(doc.category)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className="text-[11px] font-bold"
                          style={{ color: 'var(--brand-primary)' }}
                        >
                          {doc.category}
                        </span>
                        {doc.fileBlob && (
                          <span
                            className="text-[10px] font-semibold px-1.5 py-0.5 rounded-[var(--radius-sm)]"
                            style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
                          >
                            {doc.mimeType === 'application/pdf' ? 'PDF' : 'Foto'}
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-bold mt-0.5 truncate">{doc.title}</h4>
                      {doc.subtitle && doc.subtitle !== '-' && (
                        <p className="text-xs mt-0.5 line-clamp-1" style={{ color: 'var(--text-muted)' }}>
                          {doc.subtitle}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                    <IconButton
                      size="sm"
                      variant="ghost"
                      aria-label={t('editDocument')}
                      onClick={() => onEdit(doc)}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </IconButton>
                  </div>
                </div>

                <div
                  className="mt-3 pt-2.5 border-t flex items-center justify-between gap-2 text-xs"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  {hasValidCode ? (
                    <div
                      className="flex items-center gap-2 min-w-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="truncate" style={{ color: 'var(--text-muted)' }}>
                        PNR:{' '}
                        <strong className="font-mono" style={{ color: 'var(--text-primary)' }}>
                          {doc.bookingCode}
                        </strong>
                      </span>
                      <CopyButton
                        value={doc.bookingCode}
                        label={t('copyCode')}
                        copiedLabel={t('copied')}
                        className="!h-7 !px-2 !text-[11px]"
                        onCopied={() =>
                          showToast(
                            lang === 'id'
                              ? `Kode "${doc.bookingCode}" disalin!`
                              : `Code "${doc.bookingCode}" copied!`,
                            'success'
                          )
                        }
                      />
                    </div>
                  ) : (
                    <span className="text-[11px] font-medium" style={{ color: 'var(--status-success)' }}>
                      ✓ {t('savedOffline')}
                    </span>
                  )}

                  <span className="font-bold shrink-0" style={{ color: 'var(--brand-primary)' }}>
                    {t('viewTicket')} →
                  </span>
                </div>
              </m.div>
            );
          })}
        </div>
      )}
    </div>
  );
};
