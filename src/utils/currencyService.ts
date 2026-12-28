import type { CurrencyCode } from '../types/models';

export const ALLOWED_CURRENCIES: readonly CurrencyCode[] = [
  'IDR',
  'USD',
  'JPY',
  'SGD',
  'EUR',
  'MYR',
  'THB',
] as const;

export const LIVE_RATES_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours cache-first TTL
export const LIVE_RATES_UPDATED_KEY = 'tripflow_rates_updated_at';
const LIVE_RATES_ENDPOINT = 'https://open.er-api.com/v6/latest/IDR';

/**
 * Strictly validates & sanitizes a rates map (IDR per 1 unit of foreign currency).
 * Ignores any unknown or prototype-polluting keys and enforces finite positive bounds.
 */
export function sanitizeRatesMap(
  input: unknown,
  fallback: Record<CurrencyCode, number>
): Record<CurrencyCode, number> {
  const safe: Record<CurrencyCode, number> = { ...fallback };
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return safe;
  }

  const record = input as Record<string, unknown>;
  for (const code of ALLOWED_CURRENCIES) {
    if (code === 'IDR') {
      safe.IDR = 1;
      continue;
    }
    if (!Object.prototype.hasOwnProperty.call(record, code)) continue;
    const raw = record[code];
    if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0 && raw < 10_000_000) {
      safe[code] = Math.round(raw);
    }
  }

  return safe;
}

/**
 * Converts an open.er-api.com response (`1 IDR = X foreign`) into
 * `IDR per 1 unit of foreign currency` with strict schema validation.
 */
export function parseExternalRatesPayload(
  payload: unknown,
  fallback: Record<CurrencyCode, number>
): Record<CurrencyCode, number> | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const obj = payload as Record<string, unknown>;
  if (obj.result !== 'success') return null;

  const rawRates = obj.rates;
  if (!rawRates || typeof rawRates !== 'object' || Array.isArray(rawRates)) return null;

  const ratesObj = rawRates as Record<string, unknown>;
  const converted: Record<CurrencyCode, number> = { ...fallback, IDR: 1 };
  let validCount = 0;

  for (const code of ALLOWED_CURRENCIES) {
    if (code === 'IDR') continue;
    if (!Object.prototype.hasOwnProperty.call(ratesObj, code)) continue;
    const foreignPerIdr = ratesObj[code];
    if (
      typeof foreignPerIdr === 'number' &&
      Number.isFinite(foreignPerIdr) &&
      foreignPerIdr > 0
    ) {
      const idrPerUnit = Math.round(1 / foreignPerIdr);
      if (idrPerUnit > 0 && idrPerUnit < 10_000_000) {
        converted[code] = idrPerUnit;
        validCount += 1;
      }
    }
  }

  return validCount >= 3 ? converted : null;
}

export function shouldAutoRefreshRates(lastUpdatedAt: number | null, now = Date.now()): boolean {
  if (!lastUpdatedAt || !Number.isFinite(lastUpdatedAt)) return true;
  return now - lastUpdatedAt > LIVE_RATES_TTL_MS;
}

export async function fetchLiveExchangeRates(
  fallback: Record<CurrencyCode, number>
): Promise<{ rates: Record<CurrencyCode, number>; updatedAt: number } | null> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(LIVE_RATES_ENDPOINT, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;

    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) return null;

    const json: unknown = await res.json();
    const parsed = parseExternalRatesPayload(json, fallback);
    if (!parsed) return null;

    return { rates: parsed, updatedAt: Date.now() };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeout);
  }
}
