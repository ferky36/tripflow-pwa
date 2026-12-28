import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { CurrencyCode, LangCode, ResolvedTheme, ThemeMode } from '../types/models';
import { getTranslation, type TranslationKey } from '../i18n/translations';
import {
  applyThemeToDom,
  getSystemTheme,
  persistThemeMode,
  readStoredThemeMode,
  resolveTheme,
} from '../theme/theme';
import {
  fetchLiveExchangeRates,
  LIVE_RATES_UPDATED_KEY,
  sanitizeRatesMap,
  shouldAutoRefreshRates,
} from '../utils/currencyService';

export const DEFAULT_RATES_IDR_PER_UNIT: Record<CurrencyCode, number> = {
  IDR: 1,
  USD: 16200,
  JPY: 106,
  SGD: 12100,
  EUR: 17500,
  MYR: 3650,
  THB: 470,
};

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

interface AppContextValue {
  lang: LangCode;
  setLang: (lang: LangCode) => void;
  t: (key: TranslationKey) => string;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  theme: ResolvedTheme;
  toggleTheme: () => void;
  activeTripId: number | null;
  setActiveTripId: (id: number | null) => void;
  currency: CurrencyCode;
  setCurrency: (c: CurrencyCode) => void;
  rates: Record<CurrencyCode, number>;
  ratesUpdatedAt: number | null;
  ratesRefreshing: boolean;
  refreshLiveRates: (silent?: boolean) => Promise<void>;
  updateRate: (c: CurrencyCode, idrPerUnit: number) => void;
  formatMoney: (idrAmount: number) => string;
  toastMessage: string | null;
  toastVariant: ToastVariant;
  showToast: (msg: string, variant?: ToastVariant) => void;
  canInstallPwa: boolean;
  triggerInstallPwa: () => Promise<void>;
  sendTestNotification: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<LangCode>(() => {
    const saved = localStorage.getItem('tripflow_lang');
    return saved === 'en' ? 'en' : 'id';
  });

  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => readStoredThemeMode());
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(() => getSystemTheme());
  const theme = resolveTheme(themeMode, systemTheme);

  const [activeTripId, setActiveTripIdState] = useState<number | null>(() => {
    const saved = localStorage.getItem('tripflow_active_trip');
    return saved ? Number(saved) : null;
  });

  const [currency, setCurrencyState] = useState<CurrencyCode>(() => {
    const saved = localStorage.getItem('tripflow_currency') as CurrencyCode | null;
    return saved && saved in DEFAULT_RATES_IDR_PER_UNIT ? saved : 'IDR';
  });

  const [rates, setRates] = useState<Record<CurrencyCode, number>>(() => {
    try {
      const saved = localStorage.getItem('tripflow_rates');
      if (saved) return sanitizeRatesMap(JSON.parse(saved), DEFAULT_RATES_IDR_PER_UNIT);
    } catch {
      // ignore invalid storage
    }
    return { ...DEFAULT_RATES_IDR_PER_UNIT };
  });

  const [ratesUpdatedAt, setRatesUpdatedAt] = useState<number | null>(() => {
    const raw = localStorage.getItem(LIVE_RATES_UPDATED_KEY);
    const num = raw ? Number(raw) : NaN;
    return Number.isFinite(num) && num > 0 ? num : null;
  });
  const [ratesRefreshing, setRatesRefreshing] = useState(false);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastVariant, setToastVariant] = useState<ToastVariant>('success');
  const toastTimerRef = useRef<number | null>(null);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    applyThemeToDom(theme);
  }, [theme]);

  useEffect(() => {
    persistThemeMode(themeMode);
  }, [themeMode]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemTheme(e.matches ? 'dark' : 'light');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const setLang = useCallback((next: LangCode) => {
    setLangState(next);
    localStorage.setItem('tripflow_lang', next);
  }, []);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setThemeModeState(mode);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeModeState((prev) => {
      const current = resolveTheme(prev, getSystemTheme());
      return current === 'light' ? 'dark' : 'light';
    });
  }, []);

  const setActiveTripId = useCallback((id: number | null) => {
    setActiveTripIdState(id);
    if (id !== null) localStorage.setItem('tripflow_active_trip', String(id));
    else localStorage.removeItem('tripflow_active_trip');
  }, []);

  const setCurrency = useCallback((c: CurrencyCode) => {
    setCurrencyState(c);
    localStorage.setItem('tripflow_currency', c);
  }, []);

  const updateRate = useCallback((c: CurrencyCode, idrPerUnit: number) => {
    if (c === 'IDR' || idrPerUnit <= 0) return;
    setRates((prev) => {
      const next = { ...prev, [c]: idrPerUnit };
      localStorage.setItem('tripflow_rates', JSON.stringify(next));
      return next;
    });
  }, []);

  const formatMoney = useCallback(
    (idrAmount: number) => {
      const rate = rates[currency] || 1;
      const converted = idrAmount / rate;
      if (currency === 'IDR') return 'Rp ' + Math.round(converted).toLocaleString('id-ID');
      if (currency === 'JPY') return '¥' + Math.round(converted).toLocaleString('ja-JP');
      if (currency === 'USD') return '$' + converted.toFixed(2);
      if (currency === 'SGD') return 'S$' + converted.toFixed(2);
      if (currency === 'EUR') return '€' + converted.toFixed(2);
      if (currency === 'MYR') return 'RM ' + converted.toFixed(2);
      return '฿' + Math.round(converted).toLocaleString('th-TH');
    },
    [currency, rates]
  );

  const showToast = useCallback((msg: string, variant: ToastVariant = 'success') => {
    setToastVariant(variant);
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2600);
  }, []);

  const t = useCallback((key: TranslationKey) => getTranslation(lang, key), [lang]);

  const triggerInstallPwa = useCallback(async () => {
    if (!installEvent) {
      showToast(
        lang === 'id'
          ? 'Gunakan menu browser → "Add to Home Screen"'
          : 'Use browser menu → "Add to Home Screen"'
      );
      return;
    }
    await installEvent.prompt();
    const res = await installEvent.userChoice;
    if (res.outcome === 'accepted') {
      showToast(lang === 'id' ? 'Aplikasi berhasil di-install!' : 'App installed!');
      setInstallEvent(null);
    }
  }, [installEvent, lang, showToast]);

  const sendTestNotification = useCallback(async () => {
    if (!('Notification' in window)) {
      showToast(lang === 'id' ? 'Browser tidak mendukung notifikasi' : 'Notifications unsupported');
      return;
    }
    let perm = Notification.permission;
    if (perm === 'default') {
      perm = await Notification.requestPermission();
    }
    if (perm === 'granted') {
      new Notification('TripFlow — Pengingat Jadwal', {
        body:
          lang === 'id'
            ? 'Aktivitas berikutnya dimulai dalam 30 menit. Cek rute & tiketmu!'
            : 'Your next activity starts in 30 minutes. Check your route & tickets!',
        icon: '/pwa-icon.svg',
      });
      showToast(lang === 'id' ? 'Notifikasi uji terkirim!' : 'Test notification sent!');
    } else {
      showToast(lang === 'id' ? 'Izin notifikasi ditolak browser' : 'Notification permission denied');
    }
  }, [lang, showToast]);

  const refreshLiveRates = useCallback(
    async (silent = false) => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        if (!silent) {
          showToast(
            lang === 'id'
              ? 'Sedang offline — memakai kurs tersimpan'
              : 'Offline — using saved exchange rates',
            'warning'
          );
        }
        return;
      }

      setRatesRefreshing(true);
      try {
        const result = await fetchLiveExchangeRates(DEFAULT_RATES_IDR_PER_UNIT);
        if (result) {
          setRates(result.rates);
          setRatesUpdatedAt(result.updatedAt);
          localStorage.setItem('tripflow_rates', JSON.stringify(result.rates));
          localStorage.setItem(LIVE_RATES_UPDATED_KEY, String(result.updatedAt));
          if (!silent) {
            showToast(
              lang === 'id' ? 'Kurs mata uang diperbarui!' : 'Exchange rates updated!',
              'success'
            );
          }
        } else if (!silent) {
          showToast(
            lang === 'id'
              ? 'Gagal memuat kurs online — memakai kurs tersimpan'
              : 'Could not fetch live rates — using saved rates',
            'warning'
          );
        }
      } finally {
        setRatesRefreshing(false);
      }
    },
    [lang, showToast]
  );

  useEffect(() => {
    if (shouldAutoRefreshRates(ratesUpdatedAt)) {
      void refreshLiveRates(true);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        t,
        themeMode,
        setThemeMode,
        theme,
        toggleTheme,
        activeTripId,
        setActiveTripId,
        currency,
        setCurrency,
        rates,
        ratesUpdatedAt,
        ratesRefreshing,
        refreshLiveRates,
        updateRate,
        formatMoney,
        toastMessage,
        toastVariant,
        showToast,
        canInstallPwa: Boolean(installEvent),
        triggerInstallPwa,
        sendTestNotification,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
