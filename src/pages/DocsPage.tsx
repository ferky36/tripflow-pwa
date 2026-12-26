import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Copy, FileText, Trash2, Upload } from 'lucide-react';
import { db } from '../db/database';
import { useApp } from '../context/AppContext';
import type { DocCategory, PackingCategory, TravelDocument, Trip } from '../types/models';
import { BottomSheet } from '../components/BottomSheet';

const PACKING_CATS: PackingCategory[] = [
  'Dokumen',
  'Pakaian',
  'Elektronik',
  'Kesehatan',
  'Pribadi',
  'Umum',
];
const DOC_CATS: DocCategory[] = ['Penerbangan', 'Hotel', 'Transport', 'Tiket Wisata', 'Lainnya'];

interface DocsPageProps {
  trip: Trip;
}

export const DocsPage: React.FC<DocsPageProps> = ({ trip }) => {
  const { t, showToast, lang } = useApp();
  const [subTab, setSubTab] = useState<'packing' | 'vault'>('packing');

  // Packing quick add
  const [newItemText, setNewItemText] = useState('');
  const [newItemCat, setNewItemCat] = useState<PackingCategory>('Umum');

  // Upload Doc sheet
  const [uploadOpen, setUploadOpen] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docCat, setDocCat] = useState<DocCategory>('Penerbangan');
  const [docCode, setDocCode] = useState('');
  const [docSub, setDocSub] = useState('');
  const [docAddr, setDocAddr] = useState('');
  const [docFile, setDocFile] = useState<File | null>(null);

  // Preview Doc sheet
  const [previewDoc, setPreviewDoc] = useState<TravelDocument | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const packingItems =
    useLiveQuery(async () => {
      if (!trip.id) return [];
      return db.packingItems.where('tripId').equals(trip.id).reverse().toArray();
    }, [trip.id]) ?? [];

  const documents =
    useLiveQuery(async () => {
      if (!trip.id) return [];
      return db.documents.where('tripId').equals(trip.id).reverse().toArray();
    }, [trip.id]) ?? [];

  useEffect(() => {
    if (previewDoc?.fileBlob) {
      const url = URL.createObjectURL(previewDoc.fileBlob);
      setPreviewUrl(url);
      return () => URL.revokeObjectURL(url);
    } else {
      setPreviewUrl(null);
    }
  }, [previewDoc]);

  const doneCount = packingItems.filter((i) => i.done).length;
  const pct = packingItems.length > 0 ? Math.round((doneCount / packingItems.length) * 100) : 0;

  const handleAddPacking = async () => {
    if (!trip.id) return;
    const text = newItemText.trim();
    if (!text) return;
    await db.packingItems.add({
      tripId: trip.id,
      text,
      category: newItemCat,
      done: false,
    });
    setNewItemText('');
    showToast(lang === 'id' ? 'Ditambahkan ke packing list' : 'Added to packing list');
  };

  const handleTogglePacking = async (id: number, done: boolean) => {
    await db.packingItems.update(id, { done: !done });
  };

  const handleDeletePacking = async (id: number) => {
    await db.packingItems.delete(id);
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      showToast(lang === 'id' ? 'Ukuran file maksimal 10 MB' : 'Max file size is 10 MB');
      return;
    }
    setDocFile(file);
    if (!docTitle) setDocTitle(file.name.replace(/\.[^.]+$/, ''));
  };

  const handleSaveDoc = async () => {
    if (!trip.id) return;
    const title = docTitle.trim();
    if (!title) {
      showToast(lang === 'id' ? 'Isi judul dokumen dulu' : 'Enter document title');
      return;
    }

    await db.documents.add({
      tripId: trip.id,
      title,
      category: docCat,
      bookingCode: docCode.trim().toUpperCase() || '-',
      subtitle: docSub.trim() || '-',
      address: docAddr.trim() || undefined,
      fileName: docFile?.name,
      mimeType: docFile?.type,
      fileBlob: docFile ?? undefined,
      createdAt: Date.now(),
    });

    setDocTitle('');
    setDocCode('');
    setDocSub('');
    setDocAddr('');
    setDocFile(null);
    setUploadOpen(false);
    showToast(lang === 'id' ? 'Tiket tersimpan offline!' : 'Ticket saved offline!');
  };

  const handleDeleteDoc = async (id: number) => {
    await db.documents.delete(id);
    setPreviewDoc(null);
    showToast(lang === 'id' ? 'Dokumen dihapus' : 'Document deleted');
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      showToast(lang === 'id' ? `Kode "${code}" disalin!` : `Code "${code}" copied!`);
    } catch {
      showToast(code);
    }
  };

  return (
    <div className="screen-animate px-4 pt-3.5 space-y-4">
      {/* Sub-tab Segmented Control */}
      <div className="grid grid-cols-2 p-1 rounded-xl" style={{ background: 'var(--app-surface-2)' }}>
        <button
          type="button"
          onClick={() => setSubTab('packing')}
          className="py-2 rounded-lg text-xs font-bold cursor-pointer transition"
          style={{
            background: subTab === 'packing' ? 'var(--app-surface)' : 'transparent',
            color: subTab === 'packing' ? 'var(--app-text)' : 'var(--app-text-3)',
            boxShadow: subTab === 'packing' ? 'var(--app-shadow)' : 'none',
          }}
        >
          {t('packingList')} ({doneCount}/{packingItems.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('vault')}
          className="py-2 rounded-lg text-xs font-bold cursor-pointer transition"
          style={{
            background: subTab === 'vault' ? 'var(--app-surface)' : 'transparent',
            color: subTab === 'vault' ? 'var(--app-text)' : 'var(--app-text-3)',
            boxShadow: subTab === 'vault' ? 'var(--app-shadow)' : 'none',
          }}
        >
          {t('ticketVault')} ({documents.length})
        </button>
      </div>

      {/* PACKING LIST */}
      {subTab === 'packing' && (
        <div className="space-y-3.5">
          <div
            className="rounded-2xl p-4 border"
            style={{ background: 'var(--app-surface)', borderColor: 'var(--app-border)' }}
          >
            <div className="flex items-center justify-between text-xs font-bold mb-2">
              <span>{t('prepProgress')}</span>
              <span style={{ color: 'var(--app-primary)' }}>
                {doneCount} / {packingItems.length} {t('ready')}
              </span>
            </div>
            <div
              className="w-full h-2 rounded-full overflow-hidden"
              style={{ background: 'var(--app-surface-2)' }}
            >
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${pct}%`, background: 'var(--app-primary)' }}
              />
            </div>
          </div>

          {/* Quick Add Row */}
          <div className="space-y-2">
            <div className="flex gap-2">
              <input
                type="text"
                className="field-input flex-1"
                value={newItemText}
                onChange={(e) => setNewItemText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddPacking();
                }}
                placeholder={t('addPackingPlaceholder')}
              />
              <button
                type="button"
                onClick={handleAddPacking}
                className="h-[44px] px-4 rounded-xl text-xs font-bold text-white shrink-0 cursor-pointer"
                style={{ background: 'var(--app-primary)' }}
              >
                {t('addActivity')}
              </button>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {PACKING_CATS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNewItemCat(c)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0 cursor-pointer transition"
                  style={{
                    background: newItemCat === c ? 'var(--app-primary-soft)' : 'var(--app-surface)',
                    color: newItemCat === c ? 'var(--app-primary)' : 'var(--app-text-3)',
                    border: `1px solid ${newItemCat === c ? 'var(--app-primary)' : 'var(--app-border)'}`,
                  }}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          {/* Items */}
          <div className="space-y-2">
            {packingItems.map((item) => (
              <div
                key={item.id}
                onClick={() => item.id && handleTogglePacking(item.id, item.done)}
                className="rounded-2xl p-3.5 border flex items-center justify-between gap-2.5 cursor-pointer transition"
                style={{ background: 'var(--app-surface)', borderColor: 'var(--app-border)' }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition"
                    style={{
                      background: item.done ? 'var(--app-primary)' : 'transparent',
                      color: '#FFFFFF',
                      border: `1.5px solid ${item.done ? 'var(--app-primary)' : 'var(--app-input-border)'}`,
                    }}
                  >
                    {item.done && <Check className="w-3.5 h-3.5" />}
                  </span>
                  <span className={`text-sm font-medium truncate ${item.done ? 'line-through opacity-55' : ''}`}>
                    {item.text}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                  <span
                    className="text-[11px] font-semibold px-2 py-0.5 rounded-md"
                    style={{ background: 'var(--app-surface-2)', color: 'var(--app-text-3)' }}
                  >
                    {item.category}
                  </span>
                  {item.id && (
                    <button
                      type="button"
                      onClick={() => handleDeletePacking(item.id!)}
                      aria-label={t('delete')}
                      className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer"
                      style={{ color: 'var(--app-text-3)' }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* OFFLINE TICKET VAULT */}
      {subTab === 'vault' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold" style={{ color: 'var(--app-text-3)' }}>
              IndexedDB Offline Vault
            </span>
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="h-9 px-3.5 rounded-xl text-xs font-bold text-white cursor-pointer"
              style={{ background: 'var(--app-primary)' }}
            >
              {t('uploadTicket')}
            </button>
          </div>

          {documents.length === 0 ? (
            <div
              className="rounded-2xl p-6 border text-center"
              style={{ background: 'var(--app-surface)', borderColor: 'var(--app-border)' }}
            >
              <p className="text-xs" style={{ color: 'var(--app-text-3)' }}>
                {lang === 'id' ? 'Belum ada tiket atau voucher tersimpan.' : 'No tickets saved yet.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {documents.map((doc) => (
                <div
                  key={doc.id}
                  onClick={() => setPreviewDoc(doc)}
                  className="rounded-2xl p-4 border cursor-pointer transition"
                  style={{
                    background: 'var(--app-surface)',
                    borderColor: 'var(--app-border)',
                    boxShadow: 'var(--app-shadow)',
                  }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span
                      className="px-2 py-0.5 rounded-md text-[11px] font-bold"
                      style={{ background: 'var(--app-primary-soft)', color: 'var(--app-primary)' }}
                    >
                      {doc.category} {doc.fileBlob ? '• File' : ''}
                    </span>
                    <span className="text-[11px] font-semibold" style={{ color: 'var(--app-success)' }}>
                      ✓ {t('savedOffline')}
                    </span>
                  </div>
                  <h4 className="text-sm font-bold">{doc.title}</h4>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--app-text-3)' }}>
                    {doc.subtitle}
                  </p>
                  <div
                    className="mt-3 pt-2.5 border-t flex items-center justify-between text-xs"
                    style={{ borderColor: 'var(--app-border)' }}
                  >
                    <span style={{ color: 'var(--app-text-3)' }}>
                      PNR: <strong className="font-mono" style={{ color: 'var(--app-text)' }}>{doc.bookingCode}</strong>
                    </span>
                    <span className="font-bold" style={{ color: 'var(--app-primary)' }}>
                      {t('viewTicket')} →
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Upload Ticket Sheet */}
      <BottomSheet
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title={t('uploadTicket').replace('+ ', '')}
        footer={
          <button
            type="button"
            onClick={handleSaveDoc}
            className="w-full h-[46px] rounded-xl text-sm font-bold text-white cursor-pointer"
            style={{ background: 'var(--app-primary)' }}
          >
            {t('saveToVault')}
          </button>
        }
      >
        <div className="space-y-3.5 pt-1">
          <label
            className="rounded-2xl border-2 border-dashed p-5 flex flex-col items-center justify-center text-center cursor-pointer transition"
            style={{ borderColor: 'var(--app-primary)', background: 'var(--app-primary-soft)' }}
          >
            <Upload className="w-5 h-5 mb-1.5" style={{ color: 'var(--app-primary)' }} />
            <span className="text-xs font-bold" style={{ color: 'var(--app-primary)' }}>
              {docFile
                ? docFile.name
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

          <div className="field-group">
            <label htmlFor="doc-title" className="field-label">{t('docTitle')}</label>
            <input
              id="doc-title"
              type="text"
              className="field-input"
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="Contoh: Garuda Indonesia GA-404"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="field-group">
              <label htmlFor="doc-cat" className="field-label">{t('category')}</label>
              <div className="select-wrap">
                <select
                  id="doc-cat"
                  className="field-select"
                  value={docCat}
                  onChange={(e) => setDocCat(e.target.value as DocCategory)}
                >
                  {DOC_CATS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="field-group">
              <label htmlFor="doc-code" className="field-label">{t('bookingCode')}</label>
              <input
                id="doc-code"
                type="text"
                className="field-input font-mono"
                value={docCode}
                onChange={(e) => setDocCode(e.target.value)}
                placeholder="K8X9PQ"
              />
            </div>
          </div>

          <div className="field-group">
            <label htmlFor="doc-sub" className="field-label">{t('docSubtitle')}</label>
            <input
              id="doc-sub"
              type="text"
              className="field-input"
              value={docSub}
              onChange={(e) => setDocSub(e.target.value)}
              placeholder="CGK → DPS • 08:15 WIB"
            />
          </div>

          <div className="field-group">
            <label htmlFor="doc-addr" className="field-label">{t('docAddress')}</label>
            <input
              id="doc-addr"
              type="text"
              className="field-input"
              value={docAddr}
              onChange={(e) => setDocAddr(e.target.value)}
              placeholder="Terminal 3 / Alamat Hotel"
            />
          </div>
        </div>
      </BottomSheet>

      {/* Ticket Preview Sheet */}
      <BottomSheet
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.title ?? ''}
        footer={
          previewDoc?.id ? (
            <button
              type="button"
              onClick={() => handleDeleteDoc(previewDoc.id!)}
              className="w-full h-[44px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              style={{ background: 'var(--app-danger-soft)', color: 'var(--app-danger)' }}
            >
              <Trash2 className="w-4 h-4" />
              <span>{t('delete')}</span>
            </button>
          ) : undefined
        }
      >
        {previewDoc && (
          <div className="space-y-3.5 pt-1">
            <div
              className="rounded-2xl p-4 border space-y-3"
              style={{ background: 'var(--app-surface-2)', borderColor: 'var(--app-border)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px]" style={{ color: 'var(--app-text-3)' }}>
                    {t('bookingCode')}
                  </p>
                  <p className="text-xl font-extrabold font-mono tracking-wider" style={{ color: 'var(--app-primary)' }}>
                    {previewDoc.bookingCode}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copyCode(previewDoc.bookingCode)}
                  className="h-9 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  style={{
                    background: 'var(--app-surface)',
                    color: 'var(--app-text)',
                    border: '1px solid var(--app-border)',
                  }}
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{t('copyCode')}</span>
                </button>
              </div>
              <div className="text-xs space-y-1 pt-2 border-t" style={{ borderColor: 'var(--app-border)' }}>
                <p className="font-semibold">{previewDoc.subtitle}</p>
                {previewDoc.address && (
                  <p style={{ color: 'var(--app-text-3)' }}>📍 {previewDoc.address}</p>
                )}
              </div>
            </div>

            {previewUrl && previewDoc.mimeType?.startsWith('image/') && (
              <img
                src={previewUrl}
                alt={previewDoc.title}
                className="w-full rounded-2xl border object-contain max-h-[340px]"
                style={{ borderColor: 'var(--app-border)' }}
              />
            )}

            {previewUrl && previewDoc.mimeType === 'application/pdf' && (
              <div className="space-y-2">
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full h-11 rounded-xl text-xs font-bold text-white flex items-center justify-center gap-2"
                  style={{ background: 'var(--app-primary)' }}
                >
                  <FileText className="w-4 h-4" />
                  <span>{lang === 'id' ? 'Buka File PDF Offline' : 'Open Offline PDF'}</span>
                </a>
              </div>
            )}
          </div>
        )}
      </BottomSheet>
    </div>
  );
};
