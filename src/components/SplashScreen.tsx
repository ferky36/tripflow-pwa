import React, { useEffect } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { useApp } from '../context/AppContext';
import { MOTION_EASE } from '../motion/presets';

interface SplashScreenProps {
  visible: boolean;
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ visible, onFinish }) => {
  const { t } = useApp();

  useEffect(() => {
    if (!visible) return;
    const timer = window.setTimeout(onFinish, 1250);
    return () => window.clearTimeout(timer);
  }, [visible, onFinish]);

  return (
    <AnimatePresence>
      {visible && (
        <m.div
          key="splash-screen"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28, ease: MOTION_EASE.standard }}
          className="fixed inset-0 flex flex-col items-center justify-center text-white"
          style={{
            zIndex: 'var(--z-splash)',
            background: 'linear-gradient(160deg, #0F172A 0%, #0F4C5C 60%, #0D9488 100%)',
          }}
        >
          <m.div
            initial={{ opacity: 0, y: 12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.35, ease: MOTION_EASE.standard }}
            className="flex flex-col items-center px-8 text-center"
          >
            <div className="w-20 h-20 rounded-[24px] bg-white/12 border border-white/20 flex items-center justify-center mb-5 overflow-hidden">
              <svg className="w-16 h-16" viewBox="0 0 512 512" fill="none">
                <path d="M116 154H390" stroke="#FFFFFF" strokeWidth="38" strokeLinecap="round" />
                <path d="M196 154V358" stroke="#FFFFFF" strokeWidth="38" strokeLinecap="round" />
                <path d="M294 154V358" stroke="#2DD4BF" strokeWidth="38" strokeLinecap="round" />
                <path d="M294 256H368" stroke="#2DD4BF" strokeWidth="36" strokeLinecap="round" />
                <circle cx="390" cy="154" r="19" fill="#FB923C" />
              </svg>
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-white">TripFlow</h1>
            <p className="text-sm text-teal-50/90 mt-1.5 font-medium max-w-[260px]">
              {t('appTagline')}
            </p>

            <div className="w-36 h-1.5 rounded-full bg-white/20 overflow-hidden mt-7">
              <div className="splash-bar-fill w-full h-full rounded-full bg-white" />
            </div>
            <span className="text-[11px] uppercase tracking-widest text-teal-100/80 mt-3 font-semibold">
              Offline-First PWA
            </span>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>
  );
};
