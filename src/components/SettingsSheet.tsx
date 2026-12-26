import React from 'react';
import { Bell, Download, Globe, Moon, RotateCcw, Sun } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BottomSheet } from './BottomSheet';

interface SettingsSheetProps {
  open: boolean;
  onClose: () => void;
  onReplaySplash: () => void;
}

export const SettingsSheet: React.FC<SettingsSheetProps> = ({
  open,
  onClose,
  onReplaySplash,
}) => {
  const {
    t,
    lang,
    setLang,
    theme,
    toggleTheme,
    triggerInstallPwa,
    sendTestNotification,
    showToast,
  } = useApp();

  return (
    <BottomSheet open={open} onClose={onClose} title={t('settingsTitle')}>
      <div className="space-y-3 pt-1">
        {/* Language */}
        <div
          className="p-3.5 rounded-2xl border flex items-center justify-between gap-2"
          style={{ background: 'var(--app-surface-2)', borderColor: 'var(--app-border)' }}
        >
          <div className="flex items-center gap-3">
            <Globe className="w-5 h-5" style={{ color: 'var(--app-primary)' }} />
            <div>
              <p className="text-sm font-bold">{t('language')}</p>
              <p className="text-xs" style={{ color: 'var(--app-text-3)' }}>
                Indonesia / English
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const next = lang === 'id' ? 'en' : 'id';
              setLang(next);
              showToast(next === 'id' ? 'Bahasa: Indonesia' : 'Language: English');
            }}
            className="h-9 px-3.5 rounded-xl text-xs font-bold text-white cursor-pointer"
            style={{ background: 'var(--app-primary)' }}
          >
            {lang === 'id' ? 'Indonesia' : 'English'}
          </button>
        </div>

        {/* Theme */}
        <div
          className="p-3.5 rounded-2xl border flex items-center justify-between gap-2"
          style={{ background: 'var(--app-surface-2)', borderColor: 'var(--app-border)' }}
        >
          <div className="flex items-center gap-3">
            {theme === 'dark' ? (
              <Moon className="w-5 h-5" style={{ color: 'var(--app-primary)' }} />
            ) : (
              <Sun className="w-5 h-5" style={{ color: 'var(--app-primary)' }} />
            )}
            <div>
              <p className="text-sm font-bold">{t('theme')}</p>
              <p className="text-xs" style={{ color: 'var(--app-text-3)' }}>
                Light / Dark Mode
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="h-9 px-3.5 rounded-xl text-xs font-bold cursor-pointer"
            style={{
              background: 'var(--app-surface)',
              color: 'var(--app-text)',
              border: '1px solid var(--app-border)',
            }}
          >
            {theme === 'dark' ? 'Dark' : 'Light'}
          </button>
        </div>

        {/* Local Notification */}
        <div
          className="p-3.5 rounded-2xl border flex items-center justify-between gap-2"
          style={{ background: 'var(--app-surface-2)', borderColor: 'var(--app-border)' }}
        >
          <div className="flex items-center gap-3">
            <Bell className="w-5 h-5" style={{ color: 'var(--app-primary)' }} />
            <div>
              <p className="text-sm font-bold">{t('reminders')}</p>
              <p className="text-xs" style={{ color: 'var(--app-text-3)' }}>
                {t('remindersDesc')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={sendTestNotification}
            className="h-9 px-3.5 rounded-xl text-xs font-bold cursor-pointer"
            style={{ background: 'var(--app-primary-soft)', color: 'var(--app-primary)' }}
          >
            {t('testNotif')}
          </button>
        </div>

        {/* PWA Install */}
        <div
          className="p-3.5 rounded-2xl border flex items-center justify-between gap-2"
          style={{ background: 'var(--app-primary-soft)', borderColor: 'var(--app-primary)' }}
        >
          <div className="flex items-center gap-3">
            <Download className="w-5 h-5" style={{ color: 'var(--app-primary)' }} />
            <div>
              <p className="text-sm font-bold" style={{ color: 'var(--app-primary)' }}>
                {t('installPwa')}
              </p>
              <p className="text-xs" style={{ color: 'var(--app-text-2)' }}>
                {t('installPwaDesc')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={triggerInstallPwa}
            className="h-9 px-3.5 rounded-xl text-xs font-bold text-white cursor-pointer"
            style={{ background: 'var(--app-primary)' }}
          >
            {t('install')}
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            onClose();
            onReplaySplash();
          }}
          className="w-full py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          style={{ color: 'var(--app-text-3)' }}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{t('replaySplash')}</span>
        </button>
      </div>
    </BottomSheet>
  );
};
