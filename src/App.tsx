import React, { useCallback, useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Calendar,
  ChevronDown,
  ClipboardCheck,
  Map as MapIcon,
  MapPin,
  Settings,
  Share2,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { db, ensureSeedData } from './db/database';
import { AppProvider, useApp } from './context/AppContext';
import type { SharedTripPayload, TabId } from './types/models';
import { decodeSharedTripFromHash, importTripPayload } from './utils/shareUtils';
import { SplashScreen } from './components/SplashScreen';
import { Toast } from './components/Toast';
import { BottomSheet } from './components/BottomSheet';
import { TripSwitcherSheet } from './components/TripSwitcherSheet';
import { ShareSheet } from './components/ShareSheet';
import { SettingsSheet } from './components/SettingsSheet';
import { TimelinePage } from './pages/TimelinePage';
import { MapPage } from './pages/MapPage';
import { BudgetPage } from './pages/BudgetPage';
import { DocsPage } from './pages/DocsPage';
import { GeneratorPage } from './pages/GeneratorPage';

const AppContent: React.FC = () => {
  const { activeTripId, setActiveTripId, t, showToast, lang } = useApp();
  const [showSplash, setShowSplash] = useState(true);
  const [activeTab, setActiveTab] = useState<TabId>('timeline');
  const [tripsSheetOpen, setTripsSheetOpen] = useState(false);
  const [shareSheetOpen, setShareSheetOpen] = useState(false);
  const [settingsSheetOpen, setSettingsSheetOpen] = useState(false);
  const [incomingShare, setIncomingShare] = useState<SharedTripPayload | null>(null);

  // Boot: ensure IndexedDB has at least 1 trip + check URL hash for shared trip
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const seedId = await ensureSeedData();
      if (cancelled) return;
      if (activeTripId) {
        const exists = await db.trips.get(activeTripId);
        if (!exists) setActiveTripId(seedId);
      } else {
        setActiveTripId(seedId);
      }

      if (window.location.hash.startsWith('#trip=')) {
        const decoded = decodeSharedTripFromHash(window.location.hash);
        if (decoded) {
          setIncomingShare(decoded);
        } else {
          showToast(lang === 'id' ? 'Share link tidak valid atau rusak' : 'Invalid or corrupted share link');
        }
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const activeTrip = useLiveQuery(async () => {
    if (!activeTripId) return undefined;
    return db.trips.get(activeTripId);
  }, [activeTripId]);

  const memberCount =
    useLiveQuery(async () => {
      if (!activeTripId) return 0;
      return db.members.where('tripId').equals(activeTripId).count();
    }, [activeTripId]) ?? 0;

  const handleFinishSplash = useCallback(() => {
    setShowSplash(false);
  }, []);

  const handleConfirmImportShare = async () => {
    if (!incomingShare) return;
    const newId = await importTripPayload(incomingShare);
    setActiveTripId(newId);
    setIncomingShare(null);
    setActiveTab('timeline');
    showToast(
      lang === 'id'
        ? `Trip "${incomingShare.trip.name}" berhasil diimpor!`
        : `Trip "${incomingShare.trip.name}" imported!`
    );
  };

  const navItems: Array<{ id: TabId; label: string; icon: React.ReactNode }> = [
    { id: 'timeline', label: t('navTimeline'), icon: <Calendar className="w-5 h-5" /> },
    { id: 'map', label: t('navMap'), icon: <MapIcon className="w-5 h-5" /> },
    { id: 'budget', label: t('navBudget'), icon: <Wallet className="w-5 h-5" /> },
    { id: 'docs', label: t('navDocs'), icon: <ClipboardCheck className="w-5 h-5" /> },
    { id: 'generator', label: t('navGenerator'), icon: <Sparkles className="w-5 h-5" /> },
  ];

  return (
    <div className="min-h-[100dvh] w-full flex justify-center" style={{ background: 'var(--outer-bg)' }}>
      <div
        className="w-full max-w-[480px] min-h-[100dvh] flex flex-col relative shadow-xl"
        style={{ background: 'var(--app-bg)', color: 'var(--app-text)' }}
      >
        <SplashScreen visible={showSplash} onFinish={handleFinishSplash} />
        <Toast />

        {/* Sticky Top Header */}
        <header
          className="sticky top-0 z-30 px-4 pt-[max(12px,env(safe-area-inset-top))] pb-2.5 flex items-center justify-between gap-2"
          style={{ background: 'var(--app-surface)', borderBottom: '1px solid var(--app-border)' }}
        >
          <button
            type="button"
            onClick={() => setTripsSheetOpen(true)}
            className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
          >
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: 'var(--app-primary-soft)', color: 'var(--app-primary)' }}
            >
              <MapPin className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <span className="text-sm font-bold truncate" style={{ color: 'var(--app-text)' }}>
                  {activeTrip?.name ?? 'TripFlow'}
                </span>
                <ChevronDown className="w-4 h-4 shrink-0" style={{ color: 'var(--app-text-3)' }} />
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-medium" style={{ color: 'var(--app-text-3)' }}>
                <span>
                  {activeTrip?.daysCount ?? 1} {t('days')} • {memberCount || 1} {t('people')}
                </span>
                <span
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold"
                  style={{ background: 'var(--app-success-soft)', color: 'var(--app-success)' }}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-current" />
                  {t('offlineBadge')}
                </span>
              </div>
            </div>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShareSheetOpen(true)}
              aria-label={t('shareTitle')}
              className="w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer transition hover:opacity-80"
              style={{ background: 'var(--app-surface-2)', color: 'var(--app-text-2)' }}
            >
              <Share2 className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => setSettingsSheetOpen(true)}
              aria-label={t('settingsTitle')}
              className="w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer transition hover:opacity-80"
              style={{ background: 'var(--app-surface-2)', color: 'var(--app-text-2)' }}
            >
              <Settings className="w-[18px] h-[18px]" />
            </button>
          </div>
        </header>

        {/* Main Scrollable Screen */}
        <main className="flex-1 pb-[calc(88px+env(safe-area-inset-bottom,0px))]">
          {activeTrip && activeTab === 'timeline' && (
            <TimelinePage trip={activeTrip} onNavigateTab={setActiveTab} />
          )}
          {activeTrip && activeTab === 'map' && <MapPage trip={activeTrip} />}
          {activeTrip && activeTab === 'budget' && <BudgetPage trip={activeTrip} />}
          {activeTrip && activeTab === 'docs' && <DocsPage trip={activeTrip} />}
          {activeTab === 'generator' && <GeneratorPage onApplied={setActiveTab} />}
        </main>

        {/* Bottom Navigation Bar */}
        <nav
          className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] z-30 px-2 pt-2 pb-[calc(10px+env(safe-area-inset-bottom,0px))] backdrop-blur-md grid grid-cols-5 gap-1"
          style={{ background: 'var(--app-nav-bg)', borderTop: '1px solid var(--app-border)' }}
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className="flex flex-col items-center justify-center gap-1 py-1 rounded-xl cursor-pointer transition min-h-[48px]"
                style={{ color: active ? 'var(--app-primary)' : 'var(--app-text-3)' }}
              >
                {item.icon}
                <span className={`text-[11px] ${active ? 'font-bold' : 'font-semibold'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Global Bottom Sheets */}
        <TripSwitcherSheet open={tripsSheetOpen} onClose={() => setTripsSheetOpen(false)} />
        <ShareSheet
          open={shareSheetOpen}
          onClose={() => setShareSheetOpen(false)}
          trip={activeTrip ?? null}
        />
        <SettingsSheet
          open={settingsSheetOpen}
          onClose={() => setSettingsSheetOpen(false)}
          onReplaySplash={() => setShowSplash(true)}
        />

        {/* Incoming Share Link Preview Sheet */}
        <BottomSheet
          open={Boolean(incomingShare)}
          onClose={() => setIncomingShare(null)}
          title={lang === 'id' ? 'Impor Itinerary dari Link' : 'Import Shared Itinerary'}
          footer={
            <button
              type="button"
              onClick={handleConfirmImportShare}
              className="w-full h-[46px] rounded-xl text-sm font-bold text-white cursor-pointer"
              style={{ background: 'var(--app-primary)' }}
            >
              {lang === 'id' ? 'Simpan ke Aplikasi' : 'Save to App'}
            </button>
          }
        >
          {incomingShare && (
            <div className="space-y-3 pt-1">
              <div
                className="p-4 rounded-2xl border"
                style={{ background: 'var(--app-surface-2)', borderColor: 'var(--app-border)' }}
              >
                <h4 className="text-base font-bold">{incomingShare.trip.name}</h4>
                <p className="text-xs mt-1" style={{ color: 'var(--app-text-3)' }}>
                  {incomingShare.trip.destination} • {incomingShare.trip.daysCount} {t('days')} •{' '}
                  {incomingShare.activities.length}{' '}
                  {lang === 'id' ? 'aktivitas' : 'activities'}
                </p>
              </div>
              <p className="text-xs" style={{ color: 'var(--app-text-2)' }}>
                {lang === 'id'
                  ? 'Itinerary ini akan disimpan sebagai salinan baru di perangkatmu (IndexedDB).'
                  : 'This itinerary will be saved as a new offline copy on your device.'}
              </p>
            </div>
          )}
        </BottomSheet>
      </div>
    </div>
  );
};

export function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}

export default App;
