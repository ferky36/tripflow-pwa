import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { db, deleteTripCascade } from '../db/database';
import { useApp } from '../context/AppContext';
import type { Trip } from '../types/models';
import { BottomSheet } from './BottomSheet';
import { AppButton, ConfirmationDialog, IconButton } from './ui';
import { TripFormFields, type TripFormValues } from './TripFormFields';

interface TripSwitcherSheetProps {
  open: boolean;
  onClose: () => void;
}

const createEmptyForm = (): TripFormValues => ({
  name: '',
  destination: '',
  startDate: new Date().toISOString().slice(0, 10),
  daysCount: '3',
  budgetTarget: '5000000',
});

export const TripSwitcherSheet: React.FC<TripSwitcherSheetProps> = ({ open, onClose }) => {
  const { activeTripId, setActiveTripId, t, showToast, lang } = useApp();
  const trips = useLiveQuery(() => db.trips.orderBy('createdAt').reverse().toArray(), []) ?? [];

  const [mode, setMode] = useState<'list' | 'create' | 'edit'>('list');
  const [editingTripId, setEditingTripId] = useState<number | null>(null);
  const [form, setForm] = useState<TripFormValues>(createEmptyForm);
  const [saving, setSaving] = useState(false);

  const [pendingDelete, setPendingDelete] = useState<Trip | null>(null);
  const [deleting, setDeleting] = useState(false);

  const resetAndClose = () => {
    setMode('list');
    setEditingTripId(null);
    onClose();
  };

  const openCreate = () => {
    setForm(createEmptyForm());
    setEditingTripId(null);
    setMode('create');
  };

  const openEdit = (trip: Trip) => {
    if (!trip.id) return;
    setEditingTripId(trip.id);
    setForm({
      name: trip.name,
      destination: trip.destination,
      startDate: trip.startDate,
      daysCount: String(trip.daysCount),
      budgetTarget: String(trip.budgetTarget),
    });
    setMode('edit');
  };

  const handleSave = async () => {
    const cleanName = form.name.trim();
    if (!cleanName) {
      showToast(lang === 'id' ? 'Isi nama trip dulu' : 'Please enter a trip name', 'warning');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: cleanName,
        destination: form.destination.trim() || cleanName,
        startDate: form.startDate,
        daysCount: Math.max(1, Math.min(30, Number(form.daysCount) || 3)),
        budgetTarget: Math.max(0, Number(form.budgetTarget) || 0),
      };

      if (mode === 'edit' && editingTripId) {
        await db.trips.update(editingTripId, payload);
        showToast(lang === 'id' ? 'Trip diperbarui!' : 'Trip updated!', 'success');
        setMode('list');
        setEditingTripId(null);
      } else {
        const id = await db.trips.add({ ...payload, createdAt: Date.now() });
        await db.members.add({
          tripId: id,
          name: lang === 'id' ? 'Saya' : 'Me',
          color: '#0D9488',
        });
        setActiveTripId(id);
        showToast(lang === 'id' ? 'Trip baru dibuat!' : 'New trip created!', 'success');
        resetAndClose();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete?.id) return;

    setDeleting(true);
    try {
      const deletedId = pendingDelete.id;
      const deletedName = pendingDelete.name;
      await deleteTripCascade(deletedId);
      if (activeTripId === deletedId) {
        const next = trips.find((tr) => tr.id !== deletedId);
        setActiveTripId(next?.id ?? null);
      }
      showToast(
        lang === 'id' ? `Trip "${deletedName}" dihapus` : `Trip "${deletedName}" deleted`,
        'info'
      );
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  const title =
    mode === 'create' ? t('newTrip') : mode === 'edit' ? t('editTrip') : t('tripsTitle');

  return (
    <>
      <BottomSheet
        open={open}
        onClose={resetAndClose}
        title={title}
        footer={
          mode === 'list' ? (
            <AppButton fullWidth leftIcon={<Plus className="w-4 h-4" />} onClick={openCreate}>
              {t('newTrip')}
            </AppButton>
          ) : (
            <div className="flex gap-2.5">
              <AppButton
                variant="secondary"
                className="flex-1"
                disabled={saving}
                onClick={() => setMode('list')}
              >
                {t('cancel')}
              </AppButton>
              <AppButton className="flex-1" loading={saving} onClick={handleSave}>
                {mode === 'edit' ? t('updateTrip') : t('saveTrip')}
              </AppButton>
            </div>
          )
        }
      >
        {mode !== 'list' ? (
          <TripFormFields
            values={form}
            onChange={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
          />
        ) : (
          <div className="space-y-2.5 pt-1">
            {trips.length === 0 && (
              <p className="text-xs text-center py-6" style={{ color: 'var(--text-muted)' }}>
                {lang === 'id'
                  ? 'Belum ada trip tersimpan. Buat trip baru di bawah.'
                  : 'No trips saved yet. Create a new trip below.'}
              </p>
            )}
            {trips.map((trip) => {
              const isActive = trip.id === activeTripId;
              return (
                <div
                  key={trip.id}
                  onClick={() => {
                    if (trip.id) {
                      setActiveTripId(trip.id);
                      resetAndClose();
                      showToast(trip.name, 'info');
                    }
                  }}
                  className="p-3.5 rounded-[var(--radius-lg)] border flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  style={{
                    background: isActive ? 'var(--brand-primary-soft)' : 'var(--bg-subtle)',
                    borderColor: isActive ? 'var(--brand-primary)' : 'var(--border-subtle)',
                  }}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p
                        className="text-sm font-bold truncate"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {trip.name}
                      </p>
                      {isActive && (
                        <span
                          className="text-[10px] font-bold px-1.5 py-0.5 rounded-[var(--radius-sm)] shrink-0"
                          style={{
                            background: 'var(--brand-primary)',
                            color: 'var(--brand-on-primary)',
                          }}
                        >
                          {t('active')}
                        </span>
                      )}
                    </div>
                    <p
                      className="text-xs mt-0.5 truncate tabular-nums-strict"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {trip.destination} • {trip.daysCount} {t('days')} • {trip.startDate}
                    </p>
                  </div>
                  <div
                    className="flex items-center gap-1.5 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <IconButton
                      size="sm"
                      variant="surface"
                      aria-label={t('editTrip')}
                      onClick={() => openEdit(trip)}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </IconButton>
                    {trip.id && (
                      <IconButton
                        size="sm"
                        variant="danger"
                        aria-label={t('deleteTrip')}
                        onClick={() => setPendingDelete(trip)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </IconButton>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </BottomSheet>

      <ConfirmationDialog
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        onConfirm={handleConfirmDelete}
        variant="danger"
        loading={deleting}
        title={t('confirmDeleteTripTitle')}
        description={
          pendingDelete
            ? `${pendingDelete.name} — ${t('confirmDeleteTripDesc')}`
            : t('confirmDeleteTripDesc')
        }
        confirmLabel={t('delete')}
        cancelLabel={t('cancel')}
      />
    </>
  );
};
