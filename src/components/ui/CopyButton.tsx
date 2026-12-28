import React, { useState } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { Check, Copy } from 'lucide-react';
import { MOTION_EASE } from '../../motion/presets';
import { triggerHapticLight } from '../../platform/safeArea';

interface CopyButtonProps {
  value: string;
  label: string;
  copiedLabel: string;
  onCopied?: () => void;
  className?: string;
}

export const CopyButton: React.FC<CopyButtonProps> = ({
  value,
  label,
  copiedLabel,
  onCopied,
  className = '',
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // fallback silently if clipboard unavailable
    }
    triggerHapticLight();
    setCopied(true);
    onCopied?.();
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`h-9 px-3 rounded-[var(--radius-sm)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors focus-ring-visible ${className}`}
      style={{
        background: copied ? 'var(--status-success-soft)' : 'var(--bg-surface)',
        color: copied ? 'var(--status-success)' : 'var(--text-primary)',
        border: `1px solid ${copied ? 'transparent' : 'var(--border-subtle)'}`,
      }}
    >
      <AnimatePresence mode="wait" initial={false}>
        {copied ? (
          <m.span
            key="check"
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.7, opacity: 0 }}
            transition={{ duration: 0.14, ease: MOTION_EASE.standard }}
            className="inline-flex"
          >
            <Check className="w-3.5 h-3.5" />
          </m.span>
        ) : (
          <m.span
            key="copy"
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.7, opacity: 0 }}
            transition={{ duration: 0.14, ease: MOTION_EASE.standard }}
            className="inline-flex"
          >
            <Copy className="w-3.5 h-3.5" />
          </m.span>
        )}
      </AnimatePresence>
      <span>{copied ? copiedLabel : label}</span>
    </button>
  );
};
