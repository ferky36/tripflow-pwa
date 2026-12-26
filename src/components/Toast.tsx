import React from 'react';
import { Check } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const Toast: React.FC = () => {
  const { toastMessage } = useApp();

  return (
    <div
      className={`toast-pill px-4 py-2.5 rounded-full text-xs font-semibold shadow-lg flex items-center gap-2 whitespace-nowrap max-w-[90vw] ${
        toastMessage ? 'toast-visible' : ''
      }`}
      style={{ background: '#0F172A', color: '#FFFFFF' }}
      role="status"
      aria-live="polite"
    >
      <Check className="w-4 h-4 text-teal-400 shrink-0" />
      <span className="truncate">{toastMessage ?? ''}</span>
    </div>
  );
};
