import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import { useApp } from '../context/AppContext';
import type { PackingItem, TravelDocument, Trip } from '../types/models';
import { triggerHapticLight } from '../platform/safeArea';
import { ConfirmationDialog, SegmentedControl, Snackbar } from '../components/ui';
import { PackingSection } from '../components/docs/PackingSection';
import { TicketVaultSection } from '../components/docs/TicketVaultSection';
import {
  DocumentFormSheet,
  type DocumentSubmitPayload,
} from '../components/docs/DocumentFormSheet';
import { DocumentPreviewSheet } from '../components/docs/DocumentPreviewSheet';

interface DocsPageProps {
  trip: Trip;
}

export const DocsPage: React.FC<DocsPageProps> = ({ trip }) => {
  const { t, showToast, lang } = useApp();
  const [subTab, setSubTab] = useState<'packing' | 'vault'>('packing');

  const [docFormOpen, setDocFormOpen] = useState(false);
  const [docFormSession, setDocFormSession] = useState(0);
  const [editingDoc, setEditingDoc] = useState<TravelDocument | null>(null);
  const [previewDoc, setPreviewDoc] = useState<TravelDocument | null>(null);
  const [pendingDeleteDoc, setPendingDeleteDoc] = useState<TravelDocument | null>(null);
  const [deletedUndoPacking, setDeletedUndoPacking] = useState<PackingItem | null>(null);

  const packingQuery = useLiveQuery(async () => {
    if (!trip.id) return [];
    return db.packingItems.where('tripId').equals(trip.id).reverse().toArray();
  }, [trip.id]);

  const docsQuery = useLiveQuery(async () => {
    if (!trip.id) return [];
    return db.documents.where('tripId').equals(trip.id).reverse().toArray();
  }, [trip.id]);

  const packingItems = useMemo(() => packingQuery ?? [], [packingQuery]);
  const documents = useMemo(() => docsQuery ?? [], [docsQuery]);
  const doneCount = packingItems.filter((i) => i.done).length;

  const handleDeletePacking = async (item: PackingItem) => {
    if (!item.id) return;
    await db.packingItems.delete(item.id);
    setDeletedUndoPacking(item);
    triggerHapticLight();
  };

  const handleUndoDeletePacking = async () => {
    if (!deletedUndoPacking) return;
    const { id: _oldId, ...rest } = deletedUndoPacking;
    await db.packingItems.add(rest);
    setDeletedUndoPacking(null);
    showToast(lang === 'id' ? 'Barang dipulihkan' : 'Item restored', 'info');
  };

  const openNewDoc = () => {
    setEditingDoc(null);
    setDocFormSession((s) => s + 1);
    setDocFormOpen(true);
  };

  const openEditDoc = (doc: TravelDocument) => {
    setPreviewDoc(null);
    setEditingDoc(doc);
    setDocFormSession((s) => s + 1);
    setDocFormOpen(true);
  };

  const handleSaveDoc = async (payload: DocumentSubmitPayload) => {
    if (!trip.id) return;
    if (editingDoc?.id) {
      await db.documents.update(editingDoc.id, {
        title: payload.title,
        category: payload.category,
        bookingCode: payload.bookingCode,
        subtitle: payload.subtitle,
        address: payload.address,
        ...(payload.file
          ? {
              fileName: payload.file.name,
              mimeType: payload.file.type,
              fileBlob: payload.file,
            }
          : {}),
      });
      showToast(lang === 'id' ? 'Dokumen diperbarui!' : 'Document updated!', 'success');
    } else {
      await db.documents.add({
        tripId: trip.id,
        title: payload.title,
        category: payload.category,
        bookingCode: payload.bookingCode,
        subtitle: payload.subtitle,
        address: payload.address,
        fileName: payload.file?.name,
        mimeType: payload.file?.type,
        fileBlob: payload.file ?? undefined,
        createdAt: Date.now(),
      });
      showToast(lang === 'id' ? 'Tiket tersimpan offline!' : 'Ticket saved offline!', 'success');
    }
    triggerHapticLight();
  };

  const handleConfirmDeleteDoc = async () => {
    if (!pendingDeleteDoc?.id) return;
    await db.documents.delete(pendingDeleteDoc.id);
    setPendingDeleteDoc(null);
    setPreviewDoc(null);
    showToast(lang === 'id' ? 'Dokumen dihapus' : 'Document deleted', 'info');
  };

  return (
    <div className="screen-animate px-4 pt-3.5 space-y-4">
      <SegmentedControl
        value={subTab}
        onChange={setSubTab}
        options={[
          { value: 'packing', label: `${t('packingList')} (${doneCount}/${packingItems.length})` },
          { value: 'vault', label: `${t('ticketVault')} (${documents.length})` },
        ]}
      />

      {subTab === 'packing' && trip.id && (
        <PackingSection
          tripId={trip.id}
          items={packingItems}
          onDeleteItem={handleDeletePacking}
        />
      )}

      {subTab === 'vault' && (
        <TicketVaultSection
          documents={documents}
          onAddNew={openNewDoc}
          onPreview={setPreviewDoc}
          onEdit={openEditDoc}
        />
      )}

      <DocumentFormSheet
        key={docFormSession}
        open={docFormOpen}
        editingDoc={editingDoc}
        onClose={() => setDocFormOpen(false)}
        onSave={handleSaveDoc}
      />

      <DocumentPreviewSheet
        doc={previewDoc}
        onClose={() => setPreviewDoc(null)}
        onEdit={openEditDoc}
        onRequestDelete={(doc) => setPendingDeleteDoc(doc)}
      />

      <ConfirmationDialog
        open={Boolean(pendingDeleteDoc)}
        onClose={() => setPendingDeleteDoc(null)}
        onConfirm={handleConfirmDeleteDoc}
        variant="danger"
        title={t('confirmDeleteDocTitle')}
        description={
          pendingDeleteDoc
            ? `${pendingDeleteDoc.title} — ${t('confirmDeleteDocDesc')}`
            : t('confirmDeleteDocDesc')
        }
        confirmLabel={t('delete')}
        cancelLabel={t('cancel')}
      />

      <Snackbar
        open={Boolean(deletedUndoPacking)}
        message={
          deletedUndoPacking
            ? `${t('packingDeletedUndo')}: ${deletedUndoPacking.text}`
            : t('packingDeletedUndo')
        }
        actionLabel={t('undo')}
        onAction={handleUndoDeletePacking}
        onClose={() => setDeletedUndoPacking(null)}
      />
    </div>
  );
};
