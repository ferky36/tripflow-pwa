import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, ensureSeedData } from './db/database';
import { AppProvider, useApp } from './context/AppContext';
import type { SharedTripPayload, TabId } from './types/models';
import { decodeSharedTripFromHash, importTripPayload } from './utils/shareUtils';
import { SAFE_AREA_BOTTOM } from './platform/safeArea';
import { SplashScreen } from './components/SplashScreen';
import { Toast } from './components/Toast';
import { BottomSheet } from './components/BottomSheet';
import { AppHeader } from './components/AppHeader';
import { BottomNavigation } from './components/BottomNavigation';
import { PullToRefresh } from './components/PullToRefresh';
import { WelcomeOnboarding } from './components/WelcomeOnboarding';
import { TripSwitcherSheet } from './components/TripSwitcherSheet';
import { ShareSheet } from './components/ShareSheet';
import { SettingsSheet } from './components/SettingsSheet';
import { AppButton, SkeletonLoader } from './components/ui';
import { TimelinePage } from './pages/TimelinePage';
import { BudgetPage } from './pages/BudgetPage';
import { DocsPage } from './pages/DocsPage';
import { AutoPlanSheet } from './components/generator/AutoPlanSheet';

const MapPage = lazy(() => import('./pages/MapPage'));

const ONBOARDED_KEY = 'tripflow_onboarded';

const AppContent: React.FC = () => {
  const { activeTripId, setActiveTripId, t, showToast, lang } = useApp();
  const [showSplash, setShowSplash] = useState(true);
  const [showWelcome, setShowWelcome] = useState(() => {
    if (typeof window === 'undefined') return false;
    if (window.location.hash.startsWith('#trip=')) return false;
    return localStorage.getItem(ONBOARDED_KEY) !== '1';
  });
  const [activeTab, setActiveTab] = useState<TabId>('timeline');
  const [refreshTick, setRefreshTick] = useState(0);
  const [autoPlanOpen, setAutoPlanOpen] = useState(false);
  const [tripsSheetOpen, setTripsSheetOpen] = useState(false);
  const [shareSheetOpen, setShareSheetOpen] = useState(false);
  const [settingsSheetOpen, setSettingsSheetOpen] = useState(false);
  const [incomingShare, setIncomingShare] = useState<SharedTripPayload | null>(null);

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

      if (
        window.location.hash.startsWith('#t=') ||
        window.location.hash.startsWith('#trip=') ||
        window.location.hash.startsWith('#s=')
      ) {
        const decoded = await decodeSharedTripFromHash(window.location.hash);
        if (cancelled) return;
        if (decoded) {
          setIncomingShare(decoded);
          setShowWelcome(false);
        } else {
          showToast(
            lang === 'id' ? 'Share link tidak valid atau rusak' : 'Invalid or corrupted share link',
            'error'
          );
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

  const handleCompleteWelcome = useCallback(
    (newTripId?: number) => {
      localStorage.setItem(ONBOARDED_KEY, '1');
      if (newTripId) setActiveTripId(newTripId);
      setShowWelcome(false);
      setActiveTab('timeline');
    },
    [setActiveTripId]
  );

  const handleExploreSample = useCallback(() => {
    localStorage.setItem(ONBOARDED_KEY, '1');
    setShowWelcome(false);
  }, []);

  const handleConfirmImportShare = async () => {
    if (!incomingShare) return;
    const newId = await importTripPayload(incomingShare);
    localStorage.setItem(ONBOARDED_KEY, '1');
    setActiveTripId(newId);
    setIncomingShare(null);
    setActiveTab('timeline');
    showToast(
      lang === 'id'
        ? `Trip "${incomingShare.trip.name}" berhasil diimpor!`
        : `Trip "${incomingShare.trip.name}" imported!`,
      'success'
    );
  };

  const handleNavigateTab = useCallback((tab: TabId) => {
    if (tab === 'generator') {
      setAutoPlanOpen(true);
      return;
    }
    setActiveTab(tab);
  }, []);

  const handlePullRefresh = useCallback(async () => {
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        await reg?.update();
      }
    } catch {
      // ignore offline SW update errors
    }
    setRefreshTick((n) => n + 1);
    showToast(
      lang === 'id' ? 'Tampilan & data diperbarui' : 'View & data refreshed',
      'info'
    );
  }, [lang, showToast]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activeTab]);

  if (showWelcome) {
    return (
      <>
        <SplashScreen visible={showSplash} onFinish={handleFinishSplash} />
        <Toast />
        <WelcomeOnboarding
          onComplete={handleCompleteWelcome}
          onExploreSample={handleExploreSample}
        />
      </>
    );
  }

  const isMapTab = activeTab === 'map';

  return (
    <div
      className={`${isMapTab ? 'fixed inset-0 overflow-hidden' : 'min-h-[100dvh]'} w-full flex justify-center overflow-x-clip`}
      style={{ background: 'var(--bg-outer)' }}
    >
      <div
        className={`w-full max-w-[480px] min-w-0 ${isMapTab ? 'h-full overflow-hidden' : 'min-h-[100dvh]'} flex flex-col relative shadow-xl overflow-x-clip`}
        style={{ background: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
      >
        <SplashScreen visible={showSplash} onFinish={handleFinishSplash} />
        <Toast />

        <AppHeader
          activeTrip={activeTrip}
          memberCount={memberCount}
          onOpenTrips={() => setTripsSheetOpen(true)}
          onOpenShare={() => setShareSheetOpen(true)}
          onOpenSettings={() => setSettingsSheetOpen(true)}
        />

        {isMapTab ? (
          <main
            key={refreshTick}
            className="flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden"
            style={{ paddingBottom: `calc(68px + ${SAFE_AREA_BOTTOM})` }}
          >
            {activeTrip && (
              <Suspense
                fallback={
                  <div className="px-4 pt-3.5">
                    <SkeletonLoader variant="card" count={2} />
                  </div>
                }
              >
                <MapPage trip={activeTrip} onNavigateTab={handleNavigateTab} />
              </Suspense>
            )}
          </main>
        ) : (
          <PullToRefresh
            onRefresh={handlePullRefresh}
            labelPull={lang === 'id' ? 'Tarik untuk muat ulang' : 'Pull to refresh'}
            labelRelease={lang === 'id' ? 'Lepas untuk perbarui' : 'Release to refresh'}
            labelRefreshing={lang === 'id' ? 'Memperbarui...' : 'Refreshing...'}
          >
            <main
              key={refreshTick}
              className="flex-1 min-w-0"
              style={{ paddingBottom: `calc(88px + ${SAFE_AREA_BOTTOM})` }}
            >
              {activeTrip && activeTab === 'timeline' && (
                <TimelinePage trip={activeTrip} onNavigateTab={handleNavigateTab} />
              )}
              {activeTrip && activeTab === 'budget' && <BudgetPage trip={activeTrip} />}
              {activeTrip && activeTab === 'docs' && <DocsPage trip={activeTrip} />}
            </main>
          </PullToRefresh>
        )}

        <BottomNavigation
          activeTab={activeTab}
          autoPlanOpen={autoPlanOpen}
          onSelectTab={handleNavigateTab}
          onOpenAutoPlan={() => setAutoPlanOpen(true)}
        />

        <AutoPlanSheet
          open={autoPlanOpen}
          onClose={() => setAutoPlanOpen(false)}
          onApplied={() => {
            setAutoPlanOpen(false);
            setActiveTab('timeline');
          }}
        />

        <TripSwitcherSheet open={tripsSheetOpen} onClose={() => setTripsSheetOpen(false)} />
        <ShareSheet
          open={shareSheetOpen}
          onClose={() => setShareSheetOpen(false)}
          trip={activeTrip ?? null}
        />
        <SettingsSheet
          open={settingsSheetOpen}
          onClose={() => setSettingsSheetOpen(false)}
        />

        <BottomSheet
          open={Boolean(incomingShare)}
          onClose={() => setIncomingShare(null)}
          title={lang === 'id' ? 'Impor Itinerary dari Link' : 'Import Shared Itinerary'}
          footer={
            <AppButton fullWidth onClick={handleConfirmImportShare}>
              {lang === 'id' ? 'Simpan ke Aplikasi' : 'Save to App'}
            </AppButton>
          }
        >
          {incomingShare && (
            <div className="space-y-3 pt-1">
              <div
                className="p-4 rounded-[var(--radius-lg)] border"
                style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
              >
                <h4 className="text-base font-bold">{incomingShare.trip.name}</h4>
                <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                  {incomingShare.trip.destination} • {incomingShare.trip.daysCount} {t('days')} •{' '}
                  {incomingShare.activities.length}{' '}
                  {lang === 'id' ? 'aktivitas' : 'activities'}
                </p>
              </div>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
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
