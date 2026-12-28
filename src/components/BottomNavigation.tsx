import React from 'react';
import { m } from 'motion/react';
import { Calendar, ClipboardCheck, Compass, Map as MapIcon, Wallet } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { TabId } from '../types/models';
import { SPRING_TAB } from '../motion/presets';
import { SAFE_AREA_BOTTOM, triggerHapticLight } from '../platform/safeArea';

interface BottomNavigationProps {
  activeTab: TabId;
  autoPlanOpen: boolean;
  onSelectTab: (tab: TabId) => void;
  onOpenAutoPlan: () => void;
}

export const BottomNavigation: React.FC<BottomNavigationProps> = ({
  activeTab,
  autoPlanOpen,
  onSelectTab,
  onOpenAutoPlan,
}) => {
  const { t } = useApp();

  const items: Array<{
    id: TabId;
    label: string;
    icon: React.ReactNode;
    isCenter?: boolean;
  }> = [
    { id: 'timeline', label: t('navTimeline'), icon: <Calendar className="w-[19px] h-[19px]" /> },
    { id: 'map', label: t('navMap'), icon: <MapIcon className="w-[19px] h-[19px]" /> },
    {
      id: 'generator',
      label: t('navGenerator'),
      icon: <Compass className="w-[22px] h-[22px]" />,
      isCenter: true,
    },
    { id: 'budget', label: t('navBudget'), icon: <Wallet className="w-[19px] h-[19px]" /> },
    { id: 'docs', label: t('navDocs'), icon: <ClipboardCheck className="w-[19px] h-[19px]" /> },
  ];

  return (
    <nav
      aria-label="Main navigation"
      className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] px-2 pt-1.5 border-t grid grid-cols-5 items-end gap-1 surface-glass"
      style={{
        zIndex: 'var(--z-nav)',
        paddingBottom: `calc(10px + ${SAFE_AREA_BOTTOM})`,
      }}
    >
      {items.map((item) => {
        const active = activeTab === item.id;

        if (item.isCenter) {
          return (
            <button
              key={item.id}
              type="button"
              aria-expanded={autoPlanOpen}
              onClick={() => {
                triggerHapticLight();
                onOpenAutoPlan();
              }}
              className="relative flex flex-col items-center justify-end gap-1 pb-1.5 cursor-pointer min-h-[48px] focus-ring-visible group"
              style={{ color: autoPlanOpen ? 'var(--brand-primary)' : 'var(--text-muted)' }}
            >
              <span
                className="w-12 h-12 -mt-6 rounded-full flex items-center justify-center border-[3px] transition-transform duration-150 active:scale-95"
                style={{
                  background: autoPlanOpen ? 'var(--brand-primary)' : 'var(--bg-surface)',
                  color: autoPlanOpen ? 'var(--brand-on-primary)' : 'var(--brand-primary)',
                  borderColor: 'var(--bg-canvas)',
                  boxShadow: autoPlanOpen
                    ? '0 4px 12px rgba(13, 148, 136, 0.24)'
                    : '0 4px 12px rgba(15, 23, 42, 0.14), inset 0 0 0 1px var(--border-strong)',
                }}
              >
                {item.icon}
              </span>
              <span
                className={`text-[11px] leading-none ${
                  autoPlanOpen ? 'font-bold' : 'font-medium'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        }

        return (
          <button
            key={item.id}
            type="button"
            aria-current={active ? 'page' : undefined}
            onClick={() => {
              triggerHapticLight();
              onSelectTab(item.id);
            }}
            className="relative flex flex-col items-center justify-center gap-1 py-1.5 rounded-[var(--radius-md)] cursor-pointer transition-colors min-h-[48px] focus-ring-visible"
            style={{ color: active ? 'var(--brand-primary)' : 'var(--text-muted)' }}
          >
            {active && (
              <m.span
                layoutId="nav-active-pill"
                transition={SPRING_TAB}
                className="absolute inset-x-1.5 inset-y-0.5 rounded-[var(--radius-md)] -z-10"
                style={{ background: 'var(--brand-primary-soft)' }}
              />
            )}
            {item.icon}
            <span className={`text-[11px] leading-none ${active ? 'font-bold' : 'font-medium'}`}>
              {item.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
};
