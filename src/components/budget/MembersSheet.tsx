import React, { useState } from 'react';
import { Check, Pencil, Trash2, X } from 'lucide-react';
import { db } from '../../db/database';
import { useApp } from '../../context/AppContext';
import type { Expense, Member } from '../../types/models';
import { BottomSheet } from '../BottomSheet';
import { AppButton, ConfirmationDialog, IconButton } from '../ui';

const MEMBER_COLORS = ['#0D9488', '#EA580C', '#0284C7', '#059669', '#D97706', '#DC2626'];

interface MembersSheetProps {
  open: boolean;
  tripId: number;
  members: Member[];
  expenses: Expense[];
  onClose: () => void;
}

export const MembersSheet: React.FC<MembersSheetProps> = ({
  open,
  tripId,
  members,
  expenses,
  onClose,
}) => {
  const { t, lang, showToast } = useApp();
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [pendingDelete, setPendingDelete] = useState<Member | null>(null);

  const handleAdd = async () => {
    const clean = newName.trim();
    if (!clean) return;
    await db.members.add({
      tripId,
      name: clean,
      color: MEMBER_COLORS[members.length % MEMBER_COLORS.length],
    });
    setNewName('');
    showToast(lang === 'id' ? `${clean} ditambahkan ke grup` : `${clean} added to group`, 'success');
  };

  const handleSaveEdit = async (id: number) => {
    const clean = editName.trim();
    if (!clean) return;
    await db.members.update(id, { name: clean });
    setEditingId(null);
    showToast(lang === 'id' ? 'Nama anggota diperbarui' : 'Member updated', 'success');
  };

  const handleRequestDelete = (member: Member) => {
    if (!member.id) return;
    if (members.length <= 1) {
      showToast(lang === 'id' ? 'Minimal 1 anggota di grup' : 'At least 1 member required', 'warning');
      return;
    }
    const isReferenced = expenses.some(
      (e) => e.paidByMemberId === member.id || e.splitAmongMemberIds.includes(member.id!)
    );
    if (isReferenced) {
      showToast(t('memberInUseWarning'), 'warning');
      return;
    }
    setPendingDelete(member);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete?.id) return;
    await db.members.delete(pendingDelete.id);
    setPendingDelete(null);
    showToast(lang === 'id' ? 'Anggota dihapus' : 'Member removed', 'info');
  };

  return (
    <>
      <BottomSheet open={open} onClose={onClose} title={t('manageMembers')}>
        <div className="space-y-3 pt-1">
          <div className="flex gap-2">
            <input
              type="text"
              className="field-input flex-1"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleAdd();
              }}
              placeholder={lang === 'id' ? 'Nama anggota baru...' : 'New member name...'}
            />
            <AppButton onClick={handleAdd} className="shrink-0">
              {t('addActivity')}
            </AppButton>
          </div>

          <div className="space-y-2">
            {members.map((m) => {
              const isEditing = editingId === m.id;
              return (
                <div
                  key={m.id}
                  className="p-3 rounded-[var(--radius-md)] flex items-center justify-between gap-2"
                  style={{ background: 'var(--bg-subtle)' }}
                >
                  {isEditing && m.id ? (
                    <div className="flex items-center gap-1.5 flex-1">
                      <input
                        type="text"
                        className="field-input flex-1 !h-10"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void handleSaveEdit(m.id!);
                        }}
                        autoFocus
                      />
                      <IconButton
                        size="sm"
                        variant="primary"
                        aria-label="Simpan"
                        onClick={() => handleSaveEdit(m.id!)}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </IconButton>
                      <IconButton
                        size="sm"
                        variant="ghost"
                        aria-label={t('cancel')}
                        onClick={() => setEditingId(null)}
                      >
                        <X className="w-3.5 h-3.5" />
                      </IconButton>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-7 h-7 rounded-full text-white text-xs font-bold flex items-center justify-center shrink-0"
                          style={{ background: m.color }}
                        >
                          {m.name.slice(0, 2).toUpperCase()}
                        </span>
                        <span className="text-sm font-semibold truncate">{m.name}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {m.id && (
                          <IconButton
                            size="sm"
                            variant="surface"
                            aria-label={t('editMember')}
                            onClick={() => {
                              setEditingId(m.id!);
                              setEditName(m.name);
                            }}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </IconButton>
                        )}
                        {members.length > 1 && m.id && (
                          <IconButton
                            size="sm"
                            variant="danger"
                            aria-label={t('delete')}
                            onClick={() => handleRequestDelete(m)}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </IconButton>
                        )}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </BottomSheet>

      <ConfirmationDialog
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        onConfirm={handleConfirmDelete}
        variant="danger"
        title={t('confirmDeleteMemberTitle')}
        description={
          pendingDelete
            ? `${pendingDelete.name} — ${t('confirmDeleteMemberDesc')}`
            : t('confirmDeleteMemberDesc')
        }
        confirmLabel={t('delete')}
        cancelLabel={t('cancel')}
      />
    </>
  );
};
