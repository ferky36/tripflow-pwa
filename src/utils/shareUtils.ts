import LZString from 'lz-string';
import { db } from '../db/database';
import type { SharedTripPayload } from '../types/models';

export async function exportTripPayload(tripId: number): Promise<SharedTripPayload | null> {
  const trip = await db.trips.get(tripId);
  if (!trip) return null;

  const [members, activities, expenses, packingItems, documents] = await Promise.all([
    db.members.where('tripId').equals(tripId).toArray(),
    db.activities.where('tripId').equals(tripId).sortBy('sortOrder'),
    db.expenses.where('tripId').equals(tripId).toArray(),
    db.packingItems.where('tripId').equals(tripId).toArray(),
    db.documents.where('tripId').equals(tripId).toArray(),
  ]);

  const memberIndexMap = new Map<number, number>();
  members.forEach((m, idx) => {
    if (m.id !== undefined) memberIndexMap.set(m.id, idx);
  });

  return {
    v: 1,
    trip: {
      name: trip.name,
      destination: trip.destination,
      startDate: trip.startDate,
      daysCount: trip.daysCount,
      budgetTarget: trip.budgetTarget,
    },
    members: members.map((m) => ({ name: m.name, color: m.color })),
    activities: activities.map((a) => ({
      dayNumber: a.dayNumber,
      sortOrder: a.sortOrder,
      time: a.time,
      title: a.title,
      category: a.category,
      location: a.location,
      lat: a.lat,
      lng: a.lng,
      estimatedCost: a.estimatedCost,
      notes: a.notes,
    })),
    expenses: expenses.map((e) => ({
      title: e.title,
      category: e.category,
      amount: e.amount,
      paidByIndex: memberIndexMap.get(e.paidByMemberId) ?? 0,
      splitIndices: e.splitAmongMemberIds
        .map((id) => memberIndexMap.get(id))
        .filter((x): x is number => x !== undefined),
      date: e.date,
    })),
    packingItems: packingItems.map((p) => ({
      text: p.text,
      category: p.category,
      done: p.done,
    })),
    documents: documents.map((d) => ({
      title: d.title,
      category: d.category,
      bookingCode: d.bookingCode,
      subtitle: d.subtitle,
      address: d.address,
    })),
  };
}

export async function createCompressedShareUrl(tripId: number): Promise<string | null> {
  const payload = await exportTripPayload(tripId);
  if (!payload) return null;
  const compressed = LZString.compressToEncodedURIComponent(JSON.stringify(payload));
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#trip=${compressed}`;
}

export function decodeSharedTripFromHash(hash: string): SharedTripPayload | null {
  if (!hash.startsWith('#trip=')) return null;
  try {
    const raw = hash.slice('#trip='.length);
    const json = LZString.decompressFromEncodedURIComponent(raw);
    if (!json) return null;
    const parsed = JSON.parse(json) as SharedTripPayload;
    if (parsed && parsed.v === 1 && parsed.trip?.name) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function decodeSharedTripFromInput(input: string): SharedTripPayload | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/#trip=([^\s]+)/);
  if (match?.[1]) {
    return decodeSharedTripFromHash(`#trip=${match[1]}`);
  }
  return decodeSharedTripFromHash(trimmed);
}

export async function importTripPayload(payload: SharedTripPayload): Promise<number> {
  const tripId = await db.trips.add({
    ...payload.trip,
    createdAt: Date.now(),
  });

  const membersInput =
    payload.members.length > 0
      ? payload.members
      : [{ name: 'Saya', color: '#0D9488' }];

  const memberIds = await db.members.bulkAdd(
    membersInput.map((m) => ({ ...m, tripId })),
    { allKeys: true }
  );

  if (payload.activities.length > 0) {
    await db.activities.bulkAdd(payload.activities.map((a) => ({ ...a, tripId })));
  }

  if (payload.expenses.length > 0) {
    await db.expenses.bulkAdd(
      payload.expenses.map((e) => ({
        tripId,
        title: e.title,
        category: e.category,
        amount: e.amount,
        paidByMemberId: memberIds[e.paidByIndex] ?? memberIds[0],
        splitAmongMemberIds:
          e.splitIndices.length > 0
            ? e.splitIndices.map((idx) => memberIds[idx]).filter(Boolean)
            : memberIds,
        date: e.date,
      }))
    );
  }

  if (payload.packingItems.length > 0) {
    await db.packingItems.bulkAdd(payload.packingItems.map((p) => ({ ...p, tripId })));
  }

  if (payload.documents.length > 0) {
    await db.documents.bulkAdd(
      payload.documents.map((d) => ({
        ...d,
        tripId,
        createdAt: Date.now(),
      }))
    );
  }

  return tripId;
}

export async function buildWhatsAppSummary(tripId: number): Promise<string> {
  const trip = await db.trips.get(tripId);
  if (!trip) return '';
  const activities = await db.activities.where('tripId').equals(tripId).sortBy('sortOrder');

  const lines: string[] = [
    `✈️ *${trip.name}*`,
    `📍 ${trip.destination} • ${trip.daysCount} Hari (Mulai ${trip.startDate})`,
    '',
  ];

  for (let d = 1; d <= trip.daysCount; d++) {
    const items = activities
      .filter((a) => a.dayNumber === d)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.time.localeCompare(b.time));
    lines.push(`*Hari ${d}*`);
    if (items.length === 0) {
      lines.push('  - (Belum ada jadwal)');
    } else {
      items.forEach((a) => {
        lines.push(`  • ${a.time} — ${a.title} (${a.location})`);
      });
    }
    lines.push('');
  }

  lines.push('_Dibuat dengan TripFlow PWA_');
  return lines.join('\n');
}
