import React, { useLayoutEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import {
  computeCursorPosition,
  countDigitsBeforeCursor,
  formatDigitsWithSeparator,
  getCurrencyGroupSeparator,
  sanitizeDigits,
} from '../../utils/numberFormat';

export interface CurrencyInputProps {
  /** Raw numeric string (digits only, or '' when empty) */
  value: string;
  /** Called with clean digits string ('' when cleared) */
  onChange: (rawDigits: string) => void;
  id?: string;
  placeholder?: string;
  prefix?: string;
  className?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  'aria-label'?: string;
}

export const CurrencyInput: React.FC<CurrencyInputProps> = ({
  value,
  onChange,
  id,
  placeholder = '0',
  prefix,
  className = '',
  autoFocus,
  disabled,
  'aria-label': ariaLabel,
}) => {
  const { currency } = useApp();
  const separator = getCurrencyGroupSeparator(currency);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const pendingCursorRef = useRef<number | null>(null);

  const displayValue = formatDigitsWithSeparator(value, separator);

  useLayoutEffect(() => {
    if (pendingCursorRef.current === null || !inputRef.current) return;
    const pos = pendingCursorRef.current;
    pendingCursorRef.current = null;
    try {
      inputRef.current.setSelectionRange(pos, pos);
    } catch {
      // ignore if input is not focused or unsupported
    }
  }, [displayValue]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawInput = e.target.value;
    const cursor = e.target.selectionStart ?? rawInput.length;
    const digitsBefore = countDigitsBeforeCursor(rawInput, cursor);
    const nextDigits = sanitizeDigits(rawInput);
    const nextFormatted = formatDigitsWithSeparator(nextDigits, separator);

    // Adjust cursor if leading zeros were stripped
    const rawDigitsCount = rawInput.replace(/\D/g, '').length;
    const strippedCount = Math.max(0, rawDigitsCount - nextDigits.length);
    const adjustedDigitsBefore = Math.max(0, digitsBefore - strippedCount);

    pendingCursorRef.current = computeCursorPosition(nextFormatted, adjustedDigitsBefore);
    onChange(nextDigits);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Smooth UX: pressing Backspace right after a separator deletes the digit before it
    if (e.key !== 'Backspace' || !inputRef.current) return;
    const start = inputRef.current.selectionStart ?? 0;
    const end = inputRef.current.selectionEnd ?? 0;
    if (start !== end || start <= 0) return;

    if (displayValue[start - 1] === separator) {
      e.preventDefault();
      const digitsBefore = countDigitsBeforeCursor(displayValue, start);
      if (digitsBefore <= 0) return;
      const currentDigits = sanitizeDigits(displayValue);
      const nextDigits =
        currentDigits.slice(0, digitsBefore - 1) + currentDigits.slice(digitsBefore);
      const nextFormatted = formatDigitsWithSeparator(nextDigits, separator);
      pendingCursorRef.current = computeCursorPosition(nextFormatted, digitsBefore - 1);
      onChange(nextDigits);
    }
  };

  if (prefix) {
    return (
      <div className="relative">
        <span
          className="pointer-events-none select-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold"
          style={{ color: 'var(--text-muted)' }}
          aria-hidden="true"
        >
          {prefix}
        </span>
        <input
          ref={inputRef}
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          autoFocus={autoFocus}
          disabled={disabled}
          aria-label={ariaLabel}
          className={`field-input tabular-nums-strict !pl-9 ${className}`}
          value={displayValue}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
        />
      </div>
    );
  }

  return (
    <input
      ref={inputRef}
      id={id}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      autoFocus={autoFocus}
      disabled={disabled}
      aria-label={ariaLabel}
      className={`field-input tabular-nums-strict ${className}`}
      value={displayValue}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      placeholder={placeholder}
    />
  );
};
