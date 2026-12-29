import type { CurrencyCode } from '../types/models';

export type GroupSeparator = '.' | ',';

/**
 * Returns the thousands group separator matching the active currency convention.
 * IDR uses '.' (e.g. 50.000); international currencies use ',' (e.g. 50,000).
 */
export function getCurrencyGroupSeparator(currency: CurrencyCode): GroupSeparator {
  return currency === 'IDR' ? '.' : ',';
}

/**
 * Extracts clean numeric digits from any input string.
 * Returns '' when empty so users can clear the field completely.
 */
export function sanitizeDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  return digits.replace(/^0+(?=\d)/, '');
}

/**
 * Formats a raw digit string with thousands separators.
 * Empty input stays '' (never forced back to '0').
 */
export function formatDigitsWithSeparator(
  raw: string,
  separator: GroupSeparator = '.'
): string {
  const clean = sanitizeDigits(raw);
  if (!clean) return '';
  return clean.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
}

/**
 * Counts how many digit characters exist before the given cursor index.
 */
export function countDigitsBeforeCursor(value: string, cursorPos: number): number {
  let count = 0;
  const limit = Math.max(0, Math.min(cursorPos, value.length));
  for (let i = 0; i < limit; i += 1) {
    if (value[i] >= '0' && value[i] <= '9') count += 1;
  }
  return count;
}

/**
 * Computes the cursor index in a newly formatted string that preserves
 * the user's logical position after `digitsBeforeCursor` digits.
 */
export function computeCursorPosition(
  formattedValue: string,
  digitsBeforeCursor: number
): number {
  if (digitsBeforeCursor <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < formattedValue.length; i += 1) {
    const ch = formattedValue[i];
    if (ch >= '0' && ch <= '9') {
      seen += 1;
      if (seen === digitsBeforeCursor) {
        return i + 1;
      }
    }
  }
  return formattedValue.length;
}
