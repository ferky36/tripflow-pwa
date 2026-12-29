import { afterEach, describe, expect, it, vi } from 'vitest';
import LZString from 'lz-string';
import type { SharedTripPayload } from '../types/models';
import {
  decodeSharedTripFromHash,
  decodeSharedTripFromInput,
  encodeCompactShareHash,
  isShortShareLinkInput,
} from './shareUtils';

const SAMPLE_PAYLOAD: SharedTripPayload = {
  v: 1,
  trip: {
    name: 'Liburan Garut 2026',
    destination: 'Garut',
    startDate: '2026-01-01',
    daysCount: 4,
    budgetTarget: 5000000,
  },
  members: [
    { name: 'Ferdian', color: '#0D9488' },
    { name: 'Rina', color: '#2563EB' },
  ],
  activities: [
    {
      dayNumber: 1,
      sortOrder: 0,
      time: '14:00',
      title: 'Staycation',
      category: 'Hotel',
      location: 'Hotel Santika Premiere Garut',
      mapsUrl: 'https://maps.app.goo.gl/PbaqktJHftRC9uLW9',
      lat: -7.17481,
      lng: 107.88647,
      estimatedCost: 2100000,
      notes: 'Check-in sore',
      completed: true,
    },
    {
      dayNumber: 1,
      sortOrder: 1,
      time: '19:00',
      title: 'Makan Malam Sunda',
      category: 'Kuliner',
      location: 'Cipanas Garut',
      estimatedCost: 250000,
      notes: '',
    },
  ],
  expenses: [
    {
      title: 'Hotel Santika',
      category: 'Akomodasi',
      amount: 2100000,
      paidByIndex: 0,
      splitIndices: [0, 1],
      date: '2026-01-01',
    },
  ],
  packingItems: [
    { text: 'Jaket hangat', category: 'Pakaian', done: true },
    { text: 'KTP & SIM', category: 'Dokumen', done: false },
  ],
  documents: [
    {
      title: 'Voucher Hotel Santika',
      category: 'Hotel',
      bookingCode: 'SNT-8821',
      subtitle: 'Check-in 14:00',
      address: 'Jl. Cipanas Baru, Garut',
    },
  ],
};

describe('shareUtils compact v2 encoding', () => {
  it('round-trips full trip payload including mapsUrl and coords via #t= compact format', async () => {
    const hash = await encodeCompactShareHash(SAMPLE_PAYLOAD);
    expect(hash.startsWith('#t=')).toBe(true);

    const decoded = await decodeSharedTripFromHash(hash);
    expect(decoded).toEqual(SAMPLE_PAYLOAD);
  });

  it('produces significantly shorter hash than legacy v1 LZString format', async () => {
    const v1Hash = `#trip=${LZString.compressToEncodedURIComponent(JSON.stringify(SAMPLE_PAYLOAD))}`;
    const v2Hash = await encodeCompactShareHash(SAMPLE_PAYLOAD);
    expect(v2Hash.length).toBeLessThan(v1Hash.length * 0.65);
  });

  it('remains 100% backwards-compatible with legacy #trip= links', async () => {
    const v1Hash = `#trip=${LZString.compressToEncodedURIComponent(JSON.stringify(SAMPLE_PAYLOAD))}`;
    const decoded = await decodeSharedTripFromHash(v1Hash);
    expect(decoded).toEqual(SAMPLE_PAYLOAD);
  });

  it('extracts and decodes compact share URL embedded inside WhatsApp message text', async () => {
    const hash = await encodeCompactShareHash(SAMPLE_PAYLOAD);
    const waMessage = `Yuk cek jadwal kita: https://tripflow-id.pages.dev/${hash} makasih!`;
    const decoded = await decodeSharedTripFromInput(waMessage);
    expect(decoded?.trip.name).toBe('Liburan Garut 2026');
    expect(decoded?.activities[0]?.mapsUrl).toBe('https://maps.app.goo.gl/PbaqktJHftRC9uLW9');
  });

  describe('self-hosted KV short link (/s/:id and #s=:id)', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('detects /s/<id> and #s=<id> short links', () => {
      expect(isShortShareLinkInput('https://tripflow-id.pages.dev/s/Ab3x9Kp')).toBe(true);
      expect(isShortShareLinkInput('https://tripflow-id.pages.dev/#s=Ab3x9Kp')).toBe(true);
      expect(isShortShareLinkInput('https://tripflow-id.pages.dev/#t=abc')).toBe(false);
    });

    it('decodes /s/<id> pasted inside WhatsApp text via /api/shorten?id=', async () => {
      const hash = await encodeCompactShareHash(SAMPLE_PAYLOAD);
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ hash }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const waMessage = 'Nih link trip kita https://tripflow-id.pages.dev/s/Ab3x9Kp ya!';
      const decoded = await decodeSharedTripFromInput(waMessage);

      expect(fetchMock).toHaveBeenCalledWith('/api/shorten?id=Ab3x9Kp');
      expect(decoded?.trip.name).toBe('Liburan Garut 2026');
    });
  });
});
