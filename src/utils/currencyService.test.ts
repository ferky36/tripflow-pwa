import { describe, expect, it } from 'vitest';
import {
  LIVE_RATES_TTL_MS,
  parseExternalRatesPayload,
  sanitizeRatesMap,
  shouldAutoRefreshRates,
} from './currencyService';
import { DEFAULT_RATES_IDR_PER_UNIT } from '../context/AppContext';

describe('currencyService', () => {
  it('converts valid external IDR base rates accurately', () => {
    const payload = {
      result: 'success',
      rates: {
        IDR: 1,
        USD: 1 / 16500,
        JPY: 1 / 110,
        SGD: 1 / 12300,
        EUR: 1 / 17900,
        MYR: 1 / 3700,
        THB: 1 / 480,
      },
    };

    const parsed = parseExternalRatesPayload(payload, DEFAULT_RATES_IDR_PER_UNIT);
    expect(parsed).not.toBeNull();
    expect(parsed?.USD).toBe(16500);
    expect(parsed?.JPY).toBe(110);
    expect(parsed?.SGD).toBe(12300);
    expect(parsed?.IDR).toBe(1);
  });

  it('rejects malformed, poisoned, or non-finite payloads safely', () => {
    expect(parseExternalRatesPayload(null, DEFAULT_RATES_IDR_PER_UNIT)).toBeNull();
    expect(parseExternalRatesPayload({ result: 'error' }, DEFAULT_RATES_IDR_PER_UNIT)).toBeNull();

    const poisoned = JSON.parse(
      '{"__proto__":{"polluted":true},"USD":-500,"JPY":"<script>alert(1)</script>","SGD":12500}'
    );
    const safe = sanitizeRatesMap(poisoned, DEFAULT_RATES_IDR_PER_UNIT);

    expect(safe.USD).toBe(DEFAULT_RATES_IDR_PER_UNIT.USD);
    expect(safe.JPY).toBe(DEFAULT_RATES_IDR_PER_UNIT.JPY);
    expect(safe.SGD).toBe(12500);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('respects 12-hour TTL for auto refresh', () => {
    const now = 1_700_000_000_000;
    expect(shouldAutoRefreshRates(null, now)).toBe(true);
    expect(shouldAutoRefreshRates(now - 60_000, now)).toBe(false);
    expect(shouldAutoRefreshRates(now - LIVE_RATES_TTL_MS - 1, now)).toBe(true);
  });
});
