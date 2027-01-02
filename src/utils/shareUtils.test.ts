import { afterEach, describe, expect, it, vi } from 'vitest';
import LZString from 'lz-string';
import type {
  Activity,
  Expense,
  Member,
  PackingItem,
  SharedTripPayload,
  TravelDocument,
  Trip,
} from '../types/models';
import {
  decodeSharedTripFromHash,
  decodeSharedTripFromInput,
  encodeCompactShareHash,
  formatImportResultMessage,
  isShortShareLinkInput,
  matchExistingTrip,
  mergeTripMetadata,
  planActivitiesMerge,
  planDocumentsMerge,
  planExpensesMerge,
  planMembersMerge,
  planPackingMerge,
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

  it('round-trips optional trip syncId via #t= compact format', async () => {
    const payloadWithSyncId: SharedTripPayload = {
      ...SAMPLE_PAYLOAD,
      trip: { ...SAMPLE_PAYLOAD.trip, syncId: 'ab12cd34ef567890' },
    };
    const hash = await encodeCompactShareHash(payloadWithSyncId);
    const decoded = await decodeSharedTripFromHash(hash);
    expect(decoded?.trip.syncId).toBe('ab12cd34ef567890');
    expect(decoded).toEqual(payloadWithSyncId);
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

describe('shareUtils cross-device trip matching and merging', () => {
  const existingTrips: Trip[] = [
    {
      id: 1,
      syncId: 'sync-garut-01',
      name: 'Liburan Garut 2026',
      destination: 'Garut',
      startDate: '2026-01-01',
      daysCount: 3,
      budgetTarget: 4000000,
      createdAt: 1000,
    },
    {
      id: 2,
      name: 'Bali Escape 2026',
      destination: 'Bali',
      startDate: '2026-05-10',
      daysCount: 3,
      budgetTarget: 5000000,
      createdAt: 2000,
    },
  ];

  it('matches by syncId even if trip was renamed on another device', () => {
    const matched = matchExistingTrip(
      {
        syncId: 'sync-garut-01',
        name: 'Liburan Garut (Updated)',
        destination: 'Garut',
        startDate: '2026-01-02',
        daysCount: 4,
        budgetTarget: 5000000,
      },
      existingTrips
    );
    expect(matched?.id).toBe(1);
  });

  it('falls back to normalized name + destination match for legacy trips without syncId', () => {
    const matched = matchExistingTrip(
      {
        name: '  bali   escape 2026 ',
        destination: 'bali',
        startDate: '2026-05-10',
        daysCount: 4,
        budgetTarget: 6000000,
      },
      existingTrips
    );
    expect(matched?.id).toBe(2);
  });

  it('does not falsely match a different trip to the same destination', () => {
    const matched = matchExistingTrip(
      {
        name: 'Bali Akhir Tahun',
        destination: 'Bali',
        startDate: '2026-12-20',
        daysCount: 5,
        budgetTarget: 8000000,
      },
      existingTrips
    );
    expect(matched).toBeNull();
  });

  it('merges trip metadata without shrinking daysCount and preserves/adopts syncId', () => {
    const merged = mergeTripMetadata(existingTrips[1], {
      syncId: 'new-sync-id',
      name: 'Bali Escape 2026',
      destination: 'Bali',
      startDate: '2026-05-10',
      daysCount: 2,
      budgetTarget: 7000000,
    });
    expect(merged.daysCount).toBe(3);
    expect(merged.budgetTarget).toBe(7000000);
    expect(merged.syncId).toBe('new-sync-id');
  });

  it('merges members case-insensitively without duplicates', () => {
    const existing: Member[] = [
      { id: 10, tripId: 1, name: 'Ferdian', color: '#0D9488' },
      { id: 11, tripId: 1, name: 'Rina', color: '#2563EB' },
    ];
    const plan = planMembersMerge(existing, [
      { name: 'ferdian', color: '#0D9488' },
      { name: 'Budi', color: '#EA580C' },
      { name: 'RINA ', color: '#2563EB' },
    ]);

    expect(plan.toAdd).toEqual([{ name: 'Budi', color: '#EA580C' }]);
    expect(plan.incomingIndexToExistingId.get(0)).toBe(10);
    expect(plan.incomingIndexToExistingId.get(2)).toBe(11);
    expect(plan.incomingIndexToNewOffset.get(1)).toBe(0);
  });

  it('merges activities without duplicates, updates changed fields, and adds new ones', () => {
    const existing: Activity[] = [
      {
        id: 101,
        tripId: 1,
        dayNumber: 1,
        sortOrder: 0,
        time: '14:00',
        title: 'Staycation',
        category: 'Hotel',
        location: 'Hotel Santika Premiere Garut',
        photoUrl: 'https://local.example/photo.jpg',
        estimatedCost: 2100000,
        notes: 'Check-in sore',
        completed: false,
      },
      {
        id: 102,
        tripId: 1,
        dayNumber: 1,
        sortOrder: 1,
        time: '19:00',
        title: 'Makan Malam Sunda',
        category: 'Kuliner',
        location: 'Cipanas Garut',
        estimatedCost: 250000,
        notes: '',
      },
    ];

    const plan = planActivitiesMerge(
      existing,
      [
        {
          dayNumber: 1,
          sortOrder: 0,
          time: '14:00',
          title: 'Staycation',
          category: 'Hotel',
          location: 'Hotel Santika Premiere Garut',
          mapsUrl: 'https://maps.app.goo.gl/PbaqktJHftRC9uLW9',
          estimatedCost: 2100000,
          notes: 'Check-in sore + minta early check-in',
          completed: true,
        },
        // Unchanged activity -> should produce neither add nor update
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
        // Brand new activity from other device
        {
          dayNumber: 2,
          sortOrder: 0,
          time: '08:00',
          title: 'Kawah Papandayan',
          category: 'Wisata',
          location: 'Cisurupan, Garut',
          estimatedCost: 150000,
          notes: 'Bawa jaket',
        },
      ],
      1
    );

    expect(plan.toUpdate).toHaveLength(1);
    expect(plan.toUpdate[0].id).toBe(101);
    expect(plan.toUpdate[0].changes).toEqual({
      mapsUrl: 'https://maps.app.goo.gl/PbaqktJHftRC9uLW9',
      notes: 'Check-in sore + minta early check-in',
      completed: true,
    });
    expect(plan.toAdd).toHaveLength(1);
    expect(plan.toAdd[0].title).toBe('Kawah Papandayan');
  });

  it('merges expenses, packing items, and documents without creating duplicates', () => {
    const memberMap = new Map<number, number>([
      [0, 10],
      [1, 11],
    ]);
    const existingExpenses: Expense[] = [
      {
        id: 201,
        tripId: 1,
        title: 'Hotel Santika',
        category: 'Akomodasi',
        amount: 2100000,
        paidByMemberId: 10,
        splitAmongMemberIds: [10, 11],
        date: '2026-01-01',
      },
    ];
    const expPlan = planExpensesMerge(
      existingExpenses,
      [
        {
          title: 'Hotel Santika',
          category: 'Akomodasi',
          amount: 2100000,
          paidByIndex: 0,
          splitIndices: [0, 1],
          date: '2026-01-01',
          dayNumber: 1,
        },
        {
          title: 'Sate Maranggi',
          category: 'Kuliner',
          amount: 180000,
          paidByIndex: 1,
          splitIndices: [0, 1],
          date: '2026-01-01',
          dayNumber: 1,
        },
      ],
      1,
      memberMap,
      [10, 11]
    );
    expect(expPlan.toAdd).toHaveLength(1);
    expect(expPlan.toAdd[0].title).toBe('Sate Maranggi');
    expect(expPlan.toAdd[0].paidByMemberId).toBe(11);
    expect(expPlan.toUpdate).toEqual([{ id: 201, changes: { dayNumber: 1 } }]);

    const existingPacking: PackingItem[] = [
      { id: 301, tripId: 1, text: 'Jaket hangat', category: 'Pakaian', done: false },
    ];
    const packPlan = planPackingMerge(
      existingPacking,
      [
        { text: 'Jaket hangat', category: 'Pakaian', done: true },
        { text: 'Powerbank', category: 'Elektronik', done: false },
      ],
      1
    );
    expect(packPlan.toUpdate).toEqual([{ id: 301, changes: { done: true } }]);
    expect(packPlan.toAdd).toHaveLength(1);
    expect(packPlan.toAdd[0].text).toBe('Powerbank');

    const existingDocs: TravelDocument[] = [
      {
        id: 401,
        tripId: 1,
        title: 'Voucher Hotel Santika',
        category: 'Hotel',
        bookingCode: 'SNT-8821',
        subtitle: 'Check-in 14:00',
        createdAt: 1000,
      },
    ];
    const docPlan = planDocumentsMerge(
      existingDocs,
      [
        {
          title: 'Voucher Hotel Santika',
          category: 'Hotel',
          bookingCode: 'SNT-8821',
          subtitle: 'Check-in 14:00',
          address: 'Jl. Cipanas Baru, Garut',
        },
        {
          title: 'Tiket Kereta Papandayan',
          category: 'Transport',
          bookingCode: 'KAI-991',
          subtitle: '07:00 WIB',
        },
      ],
      1
    );
    expect(docPlan.toUpdate).toEqual([{ id: 401, changes: { address: 'Jl. Cipanas Baru, Garut' } }]);
    expect(docPlan.toAdd).toHaveLength(1);
    expect(docPlan.toAdd[0].bookingCode).toBe('KAI-991');
  });

  it('formats clear Indonesian and English toast messages for merged vs up-to-date trips', () => {
    expect(
      formatImportResultMessage(
        'Liburan Garut',
        {
          tripId: 1,
          action: 'merged',
          stats: {
            addedMembers: 0,
            addedActivities: 2,
            updatedActivities: 1,
            addedExpenses: 1,
            addedPackingItems: 0,
            addedDocuments: 0,
          },
        },
        'id'
      )
    ).toBe('Trip "Liburan Garut" digabungkan! (+2 aktivitas, 1 diperbarui, +1 pengeluaran)');

    expect(
      formatImportResultMessage(
        'Liburan Garut',
        {
          tripId: 1,
          action: 'merged',
          stats: {
            addedMembers: 0,
            addedActivities: 0,
            updatedActivities: 0,
            addedExpenses: 0,
            addedPackingItems: 0,
            addedDocuments: 0,
          },
        },
        'en'
      )
    ).toBe('Trip "Liburan Garut" is already up to date.');
  });
});
