import React, { useState } from 'react';
import { Check, Share2, Users } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  buildWhatsAppSettlementText,
  type MemberBalance,
  type Settlement,
} from '../../utils/splitBill';
import { triggerHapticLight } from '../../platform/safeArea';
import { AppButton, AppCard } from '../ui';
import { WhatsAppBillPreviewModal } from './WhatsAppBillPreviewModal';

interface SplitBillSectionProps {
  tripId: number;
  tripName: string;
  memberCount: number;
  balances: MemberBalance[];
  settlements: Settlement[];
  onManageMembers: () => void;
}

function readSettledMap(tripId: number): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(`tripflow_settled_${tripId}`);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

export const SplitBillSection: React.FC<SplitBillSectionProps> = ({
  tripId,
  tripName,
  memberCount,
  balances,
  settlements,
  onManageMembers,
}) => {
  const { t, formatMoney, lang } = useApp();
  const [settledKeys, setSettledKeys] = useState<Record<string, boolean>>(() =>
    readSettledMap(tripId)
  );
  const [waPreviewOpen, setWaPreviewOpen] = useState(false);
  const [waSession, setWaSession] = useState(0);

  const toggleSettled = (key: string) => {
    setSettledKeys((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(`tripflow_settled_${tripId}`, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
    triggerHapticLight();
  };

  return (
    <div className="space-y-3.5">
      <AppCard variant="outlined" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4
            className="text-xs font-bold uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            {t('groupContrib')} ({memberCount})
          </h4>
          <button
            type="button"
            onClick={onManageMembers}
            className="text-xs font-bold inline-flex items-center gap-1 cursor-pointer hover:opacity-80"
            style={{ color: 'var(--brand-primary)' }}
          >
            <Users className="w-3.5 h-3.5" />
            <span>{t('manageMembers')}</span>
          </button>
        </div>

        <div className="space-y-2.5">
          {balances.map((b) => (
            <div key={b.member.id} className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0"
                  style={{ background: b.member.color }}
                >
                  {b.member.name.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{b.member.name}</p>
                  <p className="text-[11px] tabular-nums-strict" style={{ color: 'var(--text-muted)' }}>
                    {lang === 'id' ? 'Bayar' : 'Paid'}: {formatMoney(b.paid)} •{' '}
                    {lang === 'id' ? 'Bagian' : 'Share'}: {formatMoney(Math.round(b.share))}
                  </p>
                </div>
              </div>
              <span
                className="text-xs font-bold tabular-nums-strict shrink-0"
                style={{
                  color:
                    b.net > 100
                      ? 'var(--status-success)'
                      : b.net < -100
                      ? 'var(--status-danger)'
                      : 'var(--text-muted)',
                }}
              >
                {b.net > 100 ? '+' : ''}
                {formatMoney(b.net)}
              </span>
            </div>
          ))}
        </div>
      </AppCard>

      <AppCard variant="outlined" className="space-y-3">
        <h4
          className="text-xs font-bold uppercase tracking-wider"
          style={{ color: 'var(--text-muted)' }}
        >
          {t('settlementPlan')}
        </h4>
        {settlements.length === 0 ? (
          <p className="text-xs font-semibold" style={{ color: 'var(--status-success)' }}>
            ✓ {t('allSettled')}
          </p>
        ) : (
          <div className="space-y-2.5">
            {settlements.map((s) => {
              const key = `${s.from.id}-${s.to.id}`;
              const isPaid = Boolean(settledKeys[key]);
              return (
                <div
                  key={key}
                  className="p-3 rounded-[var(--radius-md)] flex items-center justify-between gap-2"
                  style={{ background: 'var(--bg-subtle)' }}
                >
                  <div className="text-xs min-w-0">
                    <p className="font-bold truncate">
                      {s.from.name} → {s.to.name}
                    </p>
                    <p
                      className="font-bold tabular-nums-strict mt-0.5"
                      style={{ color: 'var(--brand-primary)' }}
                    >
                      {formatMoney(s.amount)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleSettled(key)}
                    className="min-h-[36px] px-3 rounded-[var(--radius-sm)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0 focus-ring-visible"
                    style={{
                      background: isPaid ? 'var(--status-success-soft)' : 'var(--bg-surface)',
                      color: isPaid ? 'var(--status-success)' : 'var(--text-primary)',
                      border: `1px solid ${isPaid ? 'transparent' : 'var(--border-subtle)'}`,
                    }}
                  >
                    {isPaid && <Check className="w-3.5 h-3.5" />}
                    <span>{isPaid ? t('settled') : t('markSettled')}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
        {settlements.length > 0 && (
          <AppButton
            fullWidth
            variant="secondary"
            size="sm"
            leftIcon={<Share2 className="w-3.5 h-3.5" />}
            onClick={() => {
              setWaSession((s) => s + 1);
              setWaPreviewOpen(true);
            }}
          >
            {t('shareBillWa')}
          </AppButton>
        )}
      </AppCard>

      <WhatsAppBillPreviewModal
        key={waSession}
        open={waPreviewOpen}
        initialText={buildWhatsAppSettlementText(tripName, settlements, formatMoney, lang)}
        onClose={() => setWaPreviewOpen(false)}
      />
    </div>
  );
};
