import React from 'react';
import { Bell, Compass, Download, Globe, Monitor, Moon, RotateCcw, Sun } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ThemeMode } from '../types/models';
import { BottomSheet } from './BottomSheet';
import { AppButton } from './ui';

interface SettingsSheetProps {
  open: boolean;
  onClose: () => void;
  onReplaySplash: () => void;
  onOpenWelcome: () => void;
}

export const SettingsSheet: React.FC<SettingsSheetProps> = ({
  open,
  onClose,
  onReplaySplash,
  onOpenWelcome,
}) => {
  const {
    t,
    lang,
    setLang,
    themeMode,
    setThemeMode,
    triggerInstallPwa,
    sendTestNotification,
    showToast,
  } = useApp();

  const themeOptions: Array<{ mode: ThemeMode; label: string; icon: React.ReactNode }> = [
    { mode: 'light', label: t('themeLight'), icon: <Sun className="w-3.5 h-3.5" /> },
    { mode: 'dark', label: t('themeDark'), icon: <Moon className="w-3.5 h-3.5" /> },
    { mode: 'system', label: t('themeSystem'), icon: <Monitor className="w-3.5 h-3.5" /> },
  ];

  return (
    <BottomSheet open={open} onClose={onClose} title={t('settingsTitle')}>
      <div className="space-y-3 pt-1">
        {/* Language */}
        <div
          className="p-3.5 rounded-[var(--radius-lg)] border flex items-center justify-between gap-2"
          style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <Globe className="w-5 h-5 shrink-0" style={{ color: 'var(--brand-primary)' }} />
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">{t('language')}</p>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Indonesia / English
              </p>
            </div>
          </div>
          <AppButton
            size="sm"
            onClick={() => {
              const next = lang === 'id' ? 'en' : 'id';
              setLang(next);
              showToast(next === 'id' ? 'Bahasa: Indonesia' : 'Language: English', 'info');
            }}
          >
            {lang === 'id' ? 'Indonesia' : 'English'}
          </AppButton>
        </div>

        {/* Theme 3-way selector */}
        <div
          className="p-3.5 rounded-[var(--radius-lg)] border space-y-2.5"
          style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
        >
          <p className="text-sm font-semibold">{t('theme')}</p>
          <div
            className="grid grid-cols-3 gap-1 p-1 rounded-[var(--radius-md)]"
            style={{ background: 'var(--bg-surface)' }}
          >
            {themeOptions.map((opt) => {
              const active = themeMode === opt.mode;
              return (
                <button
                  key={opt.mode}
                  type="button"
                  onClick={() => setThemeMode(opt.mode)}
                  className="h-9 rounded-[var(--radius-sm)] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors focus-ring-visible"
                  style={{
                    background: active ? 'var(--brand-primary)' : 'transparent',
                    color: active ? 'var(--brand-on-primary)' : 'var(--text-secondary)',
                  }}
                >
                  {opt.icon}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Local Notification */}
        <div
          className="p-3.5 rounded-[var(--radius-lg)] border flex items-center justify-between gap-2"
          style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <Bell className="w-5 h-5 shrink-0" style={{ color: 'var(--brand-primary)' }} />
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">{t('reminders')}</p>
              <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                {t('remindersDesc')}
              </p>
            </div>
          </div>
          <AppButton size="sm" variant="secondary" onClick={sendTestNotification}>
            {t('testNotif')}
          </AppButton>
        </div>

        {/* PWA Install */}
        <div
          className="p-3.5 rounded-[var(--radius-lg)] border flex items-center justify-between gap-2"
          style={{
            background: 'var(--brand-primary-soft)',
            borderColor: 'var(--brand-primary)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <Download className="w-5 h-5 shrink-0" style={{ color: 'var(--brand-primary)' }} />
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate" style={{ color: 'var(--brand-primary)' }}>
                {t('installPwa')}
              </p>
              <p className="text-xs truncate" style={{ color: 'var(--text-secondary)' }}>
                {t('installPwaDesc')}
              </p>
            </div>
          </div>
          <AppButton size="sm" onClick={triggerInstallPwa}>
            {t('install')}
          </AppButton>
        </div>

        {/* Quick utilities */}
        <div className="pt-1 space-y-1">
          <AppButton
            fullWidth
            variant="ghost"
            size="sm"
            leftIcon={<Compass className="w-3.5 h-3.5" />}
            onClick={() => {
              onClose();
              onOpenWelcome();
            }}
          >
            {t('openWelcome')}
          </AppButton>
          <AppButton
            fullWidth
            variant="ghost"
            size="sm"
            leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
            onClick={() => {
              onClose();
              onReplaySplash();
            }}
          >
            {t('replaySplash')}
          </AppButton>
        </div>
      </div>
    </BottomSheet>
  );
};
