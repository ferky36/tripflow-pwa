import LZString from 'lz-string';
import { db } from '../db/database';
import type {
  ActivityCategory,
  DocCategory,
  ExpenseCategory,
  PackingCategory,
  SharedTripPayload,
} from '../types/models';

const ACT_CATS: ActivityCategory[] = ['Wisata', 'Kuliner', 'Transport', 'Hotel', 'Belanja', 'Lainnya'];
const EXP_CATS: ExpenseCategory[] = ['Akomodasi', 'Kuliner', 'Transport', 'Aktivitas', 'Belanja', 'Lainnya'];
const PACK_CATS: PackingCategory[] = ['Dokumen', 'Pakaian', 'Elektronik', 'Kesehatan', 'Pribadi', 'Umum'];
const DOC_CATS: DocCategory[] = ['Penerbangan', 'Hotel', 'Transport', 'Tiket Wisata', 'Lainnya'];

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function readAllStreamBytes(readable: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const reader = readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        total += value.byteLength;
      }
    }
  } finally {
    reader.releaseLock();
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

async function deflateRaw(text: string): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  const cs = new CompressionStream('deflate-raw');
  const writer = cs.writable.getWriter();
  const input = new TextEncoder().encode(text);
  const readPromise = readAllStreamBytes(cs.readable);
  await writer.write(input);
  await writer.close();
  return readPromise;
}

async function inflateRaw(bytes: Uint8Array): Promise<string | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const readPromise = readAllStreamBytes(ds.readable);
  await writer.write(copy);
  await writer.close();
  const out = await readPromise;
  return new TextDecoder().decode(out);
}

/**
 * Packs a SharedTripPayload into a compact positional tuple array (v2)
 * stripping verbose JSON keys & empty optional fields for ~60-75% smaller URLs.
 */
function packV2(p: SharedTripPayload): unknown[] {
  return [
    2,
    [p.trip.name, p.trip.destination, p.trip.startDate, p.trip.daysCount, p.trip.budgetTarget],
    p.members.map((m) => [m.name, m.color]),
    p.activities.map((a) => [
      a.dayNumber,
      a.sortOrder,
      a.time,
      a.title,
      Math.max(0, ACT_CATS.indexOf(a.category)),
      a.location,
      a.lat ?? null,
      a.lng ?? null,
      a.estimatedCost || 0,
      a.notes || '',
      a.mapsUrl || '',
      a.completed ? 1 : 0,
    ]),
    p.expenses.map((e) => [
      e.title,
      Math.max(0, EXP_CATS.indexOf(e.category)),
      e.amount,
      e.paidByIndex,
      e.splitIndices,
      e.date,
      e.dayNumber ?? 0,
    ]),
    p.packingItems.map((pi) => [
      pi.text,
      Math.max(0, PACK_CATS.indexOf(pi.category)),
      pi.done ? 1 : 0,
    ]),
    p.documents.map((d) => [
      d.title,
      Math.max(0, DOC_CATS.indexOf(d.category)),
      d.bookingCode,
      d.subtitle,
      d.address || '',
    ]),
  ];
}

function unpackV2(raw: unknown): SharedTripPayload | null {
  if (!Array.isArray(raw) || raw[0] !== 2 || !Array.isArray(raw[1])) return null;
  const [name, destination, startDate, daysCount, budgetTarget] = raw[1] as [
    string,
    string,
    string,
    number,
    number,
  ];
  if (!name) return null;

  const members = Array.isArray(raw[2])
    ? (raw[2] as Array<[string, string]>).map(([mName, color]) => ({ name: mName, color }))
    : [];

  const activities = Array.isArray(raw[3])
    ? (raw[3] as unknown[][]).map((a) => ({
        dayNumber: Number(a[0]) || 1,
        sortOrder: Number(a[1]) || 0,
        time: String(a[2] ?? '09:00'),
        title: String(a[3] ?? ''),
        category: ACT_CATS[Number(a[4])] ?? 'Lainnya',
        location: String(a[5] ?? ''),
        ...(typeof a[6] === 'number' ? { lat: a[6] } : {}),
        ...(typeof a[7] === 'number' ? { lng: a[7] } : {}),
        estimatedCost: Number(a[8]) || 0,
        notes: String(a[9] ?? ''),
        ...(typeof a[10] === 'string' && a[10] ? { mapsUrl: a[10] } : {}),
        ...(a[11] ? { completed: true } : {}),
      }))
    : [];

  const expenses = Array.isArray(raw[4])
    ? (raw[4] as unknown[][]).map((e) => ({
        title: String(e[0] ?? ''),
        category: EXP_CATS[Number(e[1])] ?? 'Lainnya',
        amount: Number(e[2]) || 0,
        paidByIndex: Number(e[3]) || 0,
        splitIndices: Array.isArray(e[4]) ? (e[4] as number[]) : [],
        date: String(e[5] ?? ''),
        ...(typeof e[6] === 'number' && e[6] > 0 ? { dayNumber: e[6] } : {}),
      }))
    : [];

  const packingItems = Array.isArray(raw[5])
    ? (raw[5] as unknown[][]).map((pi) => ({
        text: String(pi[0] ?? ''),
        category: PACK_CATS[Number(pi[1])] ?? 'Umum',
        done: Boolean(pi[2]),
      }))
    : [];

  const documents = Array.isArray(raw[6])
    ? (raw[6] as unknown[][]).map((d) => ({
        title: String(d[0] ?? ''),
        category: DOC_CATS[Number(d[1])] ?? 'Lainnya',
        bookingCode: String(d[2] ?? ''),
        subtitle: String(d[3] ?? ''),
        ...(typeof d[4] === 'string' && d[4] ? { address: d[4] } : {}),
      }))
    : [];

  return {
    v: 1,
    trip: { name, destination, startDate, daysCount, budgetTarget },
    members,
    activities,
    expenses,
    packingItems,
    documents,
  };
}

export async function encodeCompactShareHash(payload: SharedTripPayload): Promise<string> {
  const packedJson = JSON.stringify(packV2(payload));
  try {
    const deflated = await deflateRaw(packedJson);
    if (deflated) {
      return `#t=${toBase64Url(deflated)}`;
    }
  } catch {
    // fallback to LZString v1
  }
  return `#trip=${LZString.compressToEncodedURIComponent(JSON.stringify(payload))}`;
}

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
      mapsUrl: a.mapsUrl,
      lat: a.lat,
      lng: a.lng,
      estimatedCost: a.estimatedCost,
      notes: a.notes,
      ...(a.completed ? { completed: true } : {}),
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
      ...(typeof e.dayNumber === 'number' && e.dayNumber > 0 ? { dayNumber: e.dayNumber } : {}),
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
  const hash = await encodeCompactShareHash(payload);
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}${hash}`;
}

/**
 * Generates a short share URL via /api/shorten when online (~24-30 chars),
 * automatically falling back to the compact v2 #t=... URL when offline.
 */
export async function createShortShareUrl(
  tripId: number
): Promise<{ url: string; shortened: boolean } | null> {
  const compactUrl = await createCompressedShareUrl(tripId);
  if (!compactUrl) return null;

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { url: compactUrl, shortened: false };
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch('/api/shorten', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: compactUrl }),
      signal: controller.signal,
    });
    if (res.ok) {
      const data = (await res.json()) as { shortUrl?: string };
      if (data.shortUrl) {
        return { url: data.shortUrl, shortened: true };
      }
    }
  } catch {
    // gracefully fall back to compact offline link
  } finally {
    window.clearTimeout(timeout);
  }

  return { url: compactUrl, shortened: false };
}

export function isShortShareLinkInput(input: string): boolean {
  const trimmed = input.trim();
  return (
    /#s=[A-Za-z0-9]{4,16}/.test(trimmed) ||
    /(?:https?:\/\/)?(?:da\.gd|is\.gd|v\.gd|(?:www\.)?tinyurl\.com)\/[A-Za-z0-9_-]+/i.test(trimmed)
  );
}

export async function decodeSharedTripFromHash(hash: string): Promise<SharedTripPayload | null> {
  // 1. Compact v2 deflate-raw format (#t=...)
  if (hash.startsWith('#t=')) {
    try {
      const raw = hash.slice('#t='.length);
      const bytes = fromBase64Url(raw);
      const json = await inflateRaw(bytes);
      if (!json) return null;
      return unpackV2(JSON.parse(json));
    } catch {
      return null;
    }
  }

  // 2. Legacy v1 LZString format (#trip=...) — 100% backwards compatible
  if (hash.startsWith('#trip=')) {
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

  // 3. KV-backed short hash (#s=<id>)
  if (hash.startsWith('#s=')) {
    const id = hash.slice('#s='.length).trim();
    if (!/^[A-Za-z0-9]{4,16}$/.test(id)) return null;
    try {
      const res = await fetch(`/api/shorten?id=${encodeURIComponent(id)}`);
      if (!res.ok) return null;
      const data = (await res.json()) as { hash?: string };
      if (data.hash) {
        return decodeSharedTripFromHash(data.hash);
      }
    } catch {
      return null;
    }
  }

  return null;
}

export async function decodeSharedTripFromInput(input: string): Promise<SharedTripPayload | null> {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const directMatch = trimmed.match(/#(t|trip|s)=([^\s]+)/);
  if (directMatch) {
    return decodeSharedTripFromHash(`#${directMatch[1]}=${directMatch[2]}`);
  }

  // External shortener link (da.gd / is.gd / v.gd / tinyurl.com) -> unwrap via /api/shorten?resolve=
  const shortMatch = trimmed.match(
    /(?:https?:\/\/)?(?:da\.gd|is\.gd|v\.gd|(?:www\.)?tinyurl\.com)\/[A-Za-z0-9_-]+/i
  );
  if (shortMatch) {
    const normalizedShort = shortMatch[0].startsWith('http')
      ? shortMatch[0]
      : `https://${shortMatch[0]}`;
    try {
      const res = await fetch(`/api/shorten?resolve=${encodeURIComponent(normalizedShort)}`);
      if (!res.ok) return null;
      const data = (await res.json()) as { resolvedUrl?: string };
      if (data.resolvedUrl) {
        const inner = data.resolvedUrl.match(/#(t|trip|s)=([^\s]+)/);
        if (inner) {
          return decodeSharedTripFromHash(`#${inner[1]}=${inner[2]}`);
        }
      }
    } catch {
      return null;
    }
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
        ...(typeof e.dayNumber === 'number' && e.dayNumber > 0 ? { dayNumber: e.dayNumber } : {}),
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
