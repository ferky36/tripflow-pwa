import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, seedSampleTrip } from './db/database';
import { AppProvider, useApp } from './context/AppContext';
import type { SharedTripPayload, TabId, Trip } from './types/models';
import type { MapFocusTarget } from './pages/MapPage';
import {
  decodeSharedTripFromHash,
  findMatchingTrip,
  formatImportResultMessage,
  importTripPayload,
} from './utils/shareUtils';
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
import { AppButton, EmptyState, SkeletonLoader } from './components/ui';
import { Compass } from 'lucide-react';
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
    const h = window.location.hash;
    if (
      h.startsWith('#trip=') ||
      h.startsWith('#t=') ||
      h.startsWith('#s=') ||
      /^\/s\/[A-Za-z0-9]{4,16}$/.test(window.location.pathname)
    ) {
      return false;
    }
    return localStorage.getItem(ONBOARDED_KEY) !== '1';
  });
  const [activeTab, setActiveTab] = useState<TabId>('timeline');
  const [mapFocusTarget, setMapFocusTarget] = useState<MapFocusTarget | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [autoPlanOpen, setAutoPlanOpen] = useState(false);
  const [tripsSheetOpen, setTripsSheetOpen] = useState(false);
  const [shareSheetOpen, setShareSheetOpen] = useState(false);
  const [settingsSheetOpen, setSettingsSheetOpen] = useState(false);
  const [incomingShare, setIncomingShare] = useState<SharedTripPayload | null>(null);
  const [incomingMatchedTrip, setIncomingMatchedTrip] = useState<Trip | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const firstTrip = await db.trips.orderBy('createdAt').first();
      if (cancelled) return;
      if (activeTripId) {
        const exists = await db.trips.get(activeTripId);
        if (!exists) setActiveTripId(firstTrip?.id ?? null);
      } else if (firstTrip?.id) {
        setActiveTripId(firstTrip.id);
      }

      const shortPathMatch = window.location.pathname.match(/^\/s\/([A-Za-z0-9]{4,16})$/);
      const shareHash =
        window.location.hash.startsWith('#t=') ||
        window.location.hash.startsWith('#trip=') ||
        window.location.hash.startsWith('#s=')
          ? window.location.hash
          : shortPathMatch
            ? `#s=${shortPathMatch[1]}`
            : null;

      if (shareHash) {
        const decoded = await decodeSharedTripFromHash(shareHash);
        if (cancelled) return;
        if (decoded) {
          const matched = await findMatchingTrip(decoded);
          if (cancelled) return;
          setIncomingShare(decoded);
          setIncomingMatchedTrip(matched);
          setShowWelcome(false);
        } else {
          showToast(
            lang === 'id' ? 'Share link tidak valid atau sudah kedaluwarsa' : 'Invalid or expired share link',
            'error'
          );
        }
        window.history.replaceState(null, '', '/');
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

  const handleExploreSample = useCallback(async () => {
    const sampleId = await seedSampleTrip();
    localStorage.setItem(ONBOARDED_KEY, '1');
    setActiveTripId(sampleId);
    setShowWelcome(false);
    setActiveTab('timeline');
  }, [setActiveTripId]);

  const handleStartEmptyApp = useCallback(() => {
    localStorage.setItem(ONBOARDED_KEY, '1');
    setShowWelcome(false);
    setActiveTab('timeline');
  }, []);

  const handleConfirmImportShare = async (mode: 'merge' | 'create' = 'merge') => {
    if (!incomingShare) return;
    const result = await importTripPayload(incomingShare, {
      mode,
      targetTripId: mode === 'merge' ? incomingMatchedTrip?.id : undefined,
    });
    localStorage.setItem(ONBOARDED_KEY, '1');
    setActiveTripId(result.tripId);
    setIncomingShare(null);
    setIncomingMatchedTrip(null);
    setActiveTab('timeline');
    showToast(formatImportResultMessage(incomingShare.trip.name, result, lang), 'success');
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
          onStartEmpty={handleStartEmptyApp}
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

        {!activeTrip ? (
          <main
            className="flex-1 flex flex-col items-center justify-center px-5"
            style={{ paddingBottom: `calc(88px + ${SAFE_AREA_BOTTOM})` }}
          >
            <EmptyState
              className="w-full"
              icon={<Compass className="w-8 h-8" />}
              title={lang === 'id' ? 'Belum ada perjalanan' : 'No trips yet'}
              description={
                lang === 'id'
                  ? 'Buat rencana liburan pertamamu secara otomatis, mulai dari nol, atau impor link trip dari teman.'
                  : 'Create your first itinerary automatically, start from scratch, or import a shared trip link.'
              }
              actionLabel={lang === 'id' ? 'Susun Rencana Baru' : 'Plan a New Trip'}
              onAction={() => setAutoPlanOpen(true)}
            />
            <div className="flex items-center gap-2.5 mt-3 w-full">
              <AppButton
                variant="secondary"
                size="sm"
                className="flex-1"
                onClick={() => setTripsSheetOpen(true)}
              >
                {lang === 'id' ? 'Buat Trip Kosong' : 'Create Blank Trip'}
              </AppButton>
              <AppButton
                variant="secondary"
                size="sm"
                className="flex-1"
                onClick={() => setShareSheetOpen(true)}
              >
                {lang === 'id' ? 'Impor Link Trip' : 'Import Trip Link'}
              </AppButton>
            </div>
          </main>
        ) : isMapTab ? (
          <main
            key={refreshTick}
            className="flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden"
            style={{ paddingBottom: `calc(68px + ${SAFE_AREA_BOTTOM})` }}
          >
            <Suspense
              fallback={
                <div className="px-4 pt-3.5">
                  <SkeletonLoader variant="card" count={2} />
                </div>
              }
            >
              <MapPage
                trip={activeTrip}
                focusTarget={mapFocusTarget}
                onNavigateTab={handleNavigateTab}
              />
            </Suspense>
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
              {activeTab === 'timeline' && (
                <TimelinePage
                  trip={activeTrip}
                  onNavigateTab={handleNavigateTab}
                  onOpenRouteForActivity={(act) => {
                    setMapFocusTarget((prev) => ({
                      dayNumber: act.dayNumber,
                      activityId: act.id,
                      seq: (prev?.seq ?? 0) + 1,
                    }));
                    setActiveTab('map');
                  }}
                />
              )}
              {activeTab === 'budget' && <BudgetPage trip={activeTrip} />}
              {activeTab === 'docs' && <DocsPage trip={activeTrip} />}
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
          onClose={() => {
            setIncomingShare(null);
            setIncomingMatchedTrip(null);
          }}
          title={
            incomingMatchedTrip
              ? lang === 'id'
                ? 'Gabungkan Itinerary dari Link'
                : 'Merge Shared Itinerary'
              : lang === 'id'
                ? 'Impor Itinerary dari Link'
                : 'Import Shared Itinerary'
          }
          footer={
            <div className="space-y-2 w-full">
              <AppButton fullWidth onClick={() => handleConfirmImportShare('merge')}>
                {incomingMatchedTrip
                  ? lang === 'id'
                    ? 'Gabungkan ke Trip Ini'
                    : 'Merge into Existing Trip'
                  : lang === 'id'
                    ? 'Simpan ke Aplikasi'
                    : 'Save to App'}
              </AppButton>
              {incomingMatchedTrip && (
                <AppButton
                  fullWidth
                  size="sm"
                  variant="secondary"
                  onClick={() => handleConfirmImportShare('create')}
                >
                  {lang === 'id' ? 'Simpan sebagai Trip Baru' : 'Save as New Trip'}
                </AppButton>
              )}
            </div>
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
                {incomingMatchedTrip
                  ? lang === 'id'
                    ? `Trip "${incomingMatchedTrip.name}" sudah tersimpan di perangkat ini. Jadwal, pengeluaran, packing list, dan dokumen baru akan digabungkan tanpa membuat duplikat.`
                    : `Trip "${incomingMatchedTrip.name}" is already saved on this device. New schedule items, expenses, packing items, and documents will be merged without duplicates.`
                  : lang === 'id'
                    ? 'Itinerary ini akan disimpan sebagai perjalanan baru di perangkatmu (IndexedDB).'
                    : 'This itinerary will be saved as a new offline trip on your device.'}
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
