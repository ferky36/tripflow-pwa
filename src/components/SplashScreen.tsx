import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';

interface SplashScreenProps {
  visible: boolean;
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ visible, onFinish }) => {
  const { t } = useApp();
  const [rendered, setRendered] = useState(visible);

  useEffect(() => {
    if (visible) {
      setRendered(true);
      const timer = window.setTimeout(() => {
        onFinish();
      }, 1650);
      return () => window.clearTimeout(timer);
    } else {
      const unmountTimer = window.setTimeout(() => {
        setRendered(false);
      }, 480);
      return () => window.clearTimeout(unmountTimer);
    }
  }, [visible, onFinish]);

  if (!rendered) return null;

  return (
    <div className={`splash-overlay ${visible ? '' : 'splash-hidden'}`} aria-hidden={!visible}>
      <div className="absolute -top-20 -right-20 w-64 h-64 rounded-full bg-white/10 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -left-20 w-72 h-72 rounded-full bg-teal-300/15 blur-3xl pointer-events-none" />

      <div className="relative flex flex-col items-center px-8 text-center">
        <div className="splash-logo-anim w-20 h-20 rounded-[24px] bg-white/10 backdrop-blur-md border border-white/20 shadow-xl flex items-center justify-center mb-5 overflow-hidden">
          <svg className="w-16 h-16" viewBox="0 0 512 512" fill="none">
            <path d="M116 154H390" stroke="#FFFFFF" strokeWidth="38" strokeLinecap="round" />
            <path d="M196 154V358" stroke="#FFFFFF" strokeWidth="38" strokeLinecap="round" />
            <path d="M294 154V358" stroke="#2DD4BF" strokeWidth="38" strokeLinecap="round" />
            <path d="M294 256H368" stroke="#2DD4BF" strokeWidth="36" strokeLinecap="round" />
            <circle cx="390" cy="154" r="19" fill="#FB923C" />
          </svg>
        </div>

        <h1 className="splash-text-anim text-3xl font-bold tracking-tight text-white">TripFlow</h1>
        <p className="splash-text-anim text-sm text-teal-50/90 mt-1.5 font-medium max-w-[260px]">
          {t('appTagline')}
        </p>

        <div className="splash-text-anim w-36 h-1.5 rounded-full bg-white/20 overflow-hidden mt-8">
          <div className="splash-bar-fill w-full h-full rounded-full bg-white" />
        </div>
        <span className="splash-text-anim text-[11px] uppercase tracking-widest text-teal-100/80 mt-3 font-semibold">
          Offline-First PWA
        </span>
      </div>
    </div>
  );
};
