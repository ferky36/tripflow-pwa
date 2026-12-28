import React, { useEffect, useState } from 'react';
import { m } from 'motion/react';
import { Check, Compass } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { TravelStyle } from '../../utils/offlineGenerator';
import { MOTION_EASE } from '../../motion/presets';

interface PlanProcessingViewProps {
  destination: string;
  days: number;
  style: TravelStyle;
}

export const PlanProcessingView: React.FC<PlanProcessingViewProps> = ({
  destination,
  days,
  style,
}) => {
  const { lang } = useApp();
  const [activeStep, setActiveStep] = useState(0);

  const steps =
    lang === 'id'
      ? [
          `Memilih spot terbaik di ${destination}...`,
          `Menyusun ritme ${days} hari (${style})...`,
          'Menghitung estimasi budget & packing list...',
        ]
      : [
          `Picking top spots in ${destination}...`,
          `Balancing ${days}-day ${style} pace...`,
          'Estimating budget & packing essentials...',
        ];

  useEffect(() => {
    const t1 = window.setTimeout(() => setActiveStep(1), 380);
    const t2 = window.setTimeout(() => setActiveStep(2), 780);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  const progressPct = activeStep === 0 ? 34 : activeStep === 1 ? 68 : 96;

  return (
    <m.div
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.22, ease: MOTION_EASE.standard }}
      className="py-8 px-4 flex flex-col items-center text-center space-y-5"
    >
      {/* Animated Compass Emblem */}
      <div className="relative w-16 h-16 flex items-center justify-center">
        <m.div
          animate={{ rotate: 360 }}
          transition={{ duration: 2.2, ease: 'linear', repeat: Infinity }}
          className="absolute inset-0 rounded-full border-2 border-dashed"
          style={{ borderColor: 'var(--brand-primary)', opacity: 0.45 }}
        />
        <div
          className="w-12 h-12 rounded-full flex items-center justify-center"
          style={{
            background: 'var(--brand-primary-soft)',
            color: 'var(--brand-primary)',
          }}
        >
          <Compass className="w-6 h-6" />
        </div>
      </div>

      {/* Heading */}
      <div className="space-y-1">
        <h3 className="text-base font-bold tracking-tight">
          {lang === 'id'
            ? `Menyiapkan liburan ke ${destination}`
            : `Building your ${destination} plan`}
        </h3>
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          {lang === 'id'
            ? 'Sebentar ya, jadwal dan rute sedang dirangkai...'
            : 'Hang tight, putting your itinerary together...'}
        </p>
      </div>

      {/* Smooth Progress Bar */}
      <div
        className="w-full max-w-[260px] h-1.5 rounded-full overflow-hidden"
        style={{ background: 'var(--bg-subtle)' }}
      >
        <div
          className="h-full rounded-full transition-all duration-350 ease-out"
          style={{
            width: `${progressPct}%`,
            background: 'var(--brand-primary)',
          }}
        />
      </div>

      {/* Staged Checklist */}
      <div
        className="w-full max-w-[300px] rounded-[var(--radius-lg)] p-3.5 border space-y-2.5 text-left"
        style={{
          background: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {steps.map((label, idx) => {
          const done = idx < activeStep;
          const current = idx === activeStep;
          return (
            <div
              key={label}
              className="flex items-center gap-2.5 text-xs transition-opacity duration-200"
              style={{ opacity: idx <= activeStep ? 1 : 0.4 }}
            >
              <span
                className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors duration-200"
                style={{
                  background: done
                    ? 'var(--brand-primary)'
                    : current
                    ? 'var(--brand-primary-soft)'
                    : 'var(--bg-subtle)',
                  color: done
                    ? 'var(--brand-on-primary)'
                    : current
                    ? 'var(--brand-primary)'
                    : 'var(--text-muted)',
                }}
              >
                {done ? (
                  <Check className="w-3 h-3" strokeWidth={3} />
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full bg-current" />
                )}
              </span>
              <span
                className={done || current ? 'font-semibold' : 'font-medium'}
                style={{
                  color: done || current ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
              >
                {label}
              </span>
            </div>
          );
        })}
      </div>
    </m.div>
  );
};
