import { describe, expect, it } from 'vitest';
import {
  computeCursorPosition,
  countDigitsBeforeCursor,
  formatDigitsWithSeparator,
  getCurrencyGroupSeparator,
  sanitizeDigits,
} from './numberFormat';

describe('numberFormat', () => {
  it('uses dot for IDR and comma for other currencies', () => {
    expect(getCurrencyGroupSeparator('IDR')).toBe('.');
    expect(getCurrencyGroupSeparator('USD')).toBe(',');
    expect(getCurrencyGroupSeparator('JPY')).toBe(',');
    expect(getCurrencyGroupSeparator('SGD')).toBe(',');
  });

  it('allows clearing input to empty string without forcing zero', () => {
    expect(sanitizeDigits('')).toBe('');
    expect(formatDigitsWithSeparator('', '.')).toBe('');
    expect(formatDigitsWithSeparator('...', '.')).toBe('');
  });

  it('strips extra leading zeros while preserving single zero', () => {
    expect(sanitizeDigits('0')).toBe('0');
    expect(sanitizeDigits('00050000')).toBe('50000');
    expect(formatDigitsWithSeparator('0', '.')).toBe('0');
    expect(formatDigitsWithSeparator('0050000', '.')).toBe('50.000');
  });

  it('formats thousands with the selected separator', () => {
    expect(formatDigitsWithSeparator('50000', '.')).toBe('50.000');
    expect(formatDigitsWithSeparator('1250000', '.')).toBe('1.250.000');
    expect(formatDigitsWithSeparator('1250000', ',')).toBe('1,250,000');
  });

  it('preserves cursor position accurately when editing in the middle', () => {
    // Editing "50.000" -> insert "5" after "5" => "550.000"
    const before = countDigitsBeforeCursor('550.000', 2); // 2 digits ("55")
    expect(before).toBe(2);
    expect(computeCursorPosition('550.000', before)).toBe(2);

    // Editing "1250.000" (after inserting '2' before '5') -> formatted "1.250.000"
    expect(computeCursorPosition('1.250.000', 2)).toBe(3); // after "1.2"
    expect(computeCursorPosition('1.250.000', 0)).toBe(0);
  });
});
