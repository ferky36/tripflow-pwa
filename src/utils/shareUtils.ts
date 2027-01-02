import LZString from 'lz-string';
import { db } from '../db/database';
import type {
  Activity,
  ActivityCategory,
  DocCategory,
  Expense,
  ExpenseCategory,
  LangCode,
  Member,
  PackingCategory,
  PackingItem,
  SharedTripPayload,
  TravelDocument,
  Trip,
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

function generateSyncId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Packs a SharedTripPayload into a compact positional tuple array (v2)
 * stripping verbose JSON keys & empty optional fields for ~60-75% smaller URLs.
 */
function packV2(p: SharedTripPayload): unknown[] {
  return [
    2,
    [
      p.trip.name,
      p.trip.destination,
      p.trip.startDate,
      p.trip.daysCount,
      p.trip.budgetTarget,
      ...(p.trip.syncId ? [p.trip.syncId] : []),
    ],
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
  const [name, destination, startDate, daysCount, budgetTarget, rawSyncId] = raw[1] as [
    string,
    string,
    string,
    number,
    number,
    string?,
  ];
  if (!name) return null;
  const syncId = typeof rawSyncId === 'string' && rawSyncId.trim() ? rawSyncId.trim() : undefined;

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
    trip: {
      name,
      destination,
      startDate,
      daysCount,
      budgetTarget,
      ...(syncId ? { syncId } : {}),
    },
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

  let syncId = trip.syncId?.trim() || '';
  if (!syncId) {
    syncId = generateSyncId();
    await db.trips.update(tripId, { syncId });
  }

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
      syncId,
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
    /(?:^|[\s/])\/s\/[A-Za-z0-9]{4,16}(?:[\s/?#]|$)/.test(trimmed) ||
    /https?:\/\/[^\s/]+\/s\/[A-Za-z0-9]{4,16}\b/i.test(trimmed)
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

  // Self-hosted short share path (https://<domain>/s/<id> or /s/<id>)
  const shortPathMatch = trimmed.match(/(?:https?:\/\/[^\s/]+)?\/s\/([A-Za-z0-9]{4,16})(?=[\s/?#.,!)]|$)/i);
  if (shortPathMatch?.[1]) {
    return decodeSharedTripFromHash(`#s=${shortPathMatch[1]}`);
  }

  return decodeSharedTripFromHash(trimmed);
}

export interface ImportTripOptions {
  /** 'merge' (default) merges into a matching existing trip when found; 'create' always creates a new trip. */
  mode?: 'merge' | 'create';
  /** Optional explicit existing trip ID to merge into. */
  targetTripId?: number;
}

export interface ImportTripStats {
  addedMembers: number;
  addedActivities: number;
  updatedActivities: number;
  addedExpenses: number;
  addedPackingItems: number;
  addedDocuments: number;
}

export interface ImportTripResult {
  tripId: number;
  action: 'created' | 'merged';
  matchedTripName?: string;
  stats: ImportTripStats;
}

function normalizeKey(value: string | undefined): string {
  return (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function pickMostRecentTrip(trips: Trip[]): Trip {
  return [...trips].sort((a, b) => (b.createdAt - a.createdAt) || ((b.id ?? 0) - (a.id ?? 0)))[0];
}

/**
 * Matches an incoming shared trip against existing local trips.
 * Priority:
 * 1. Exact syncId match (handles renamed trips or edited dates across devices)
 * 2. Normalized name + destination + startDate match (legacy trips created before syncId)
 * 3. Normalized name + destination match (most recently created trip)
 */
export function matchExistingTrip(
  incomingTrip: SharedTripPayload['trip'],
  existingTrips: Trip[]
): Trip | null {
  if (existingTrips.length === 0) return null;

  const incomingSyncId = incomingTrip.syncId?.trim();
  if (incomingSyncId) {
    const bySyncId = existingTrips.find((t) => t.syncId?.trim() === incomingSyncId);
    if (bySyncId) return bySyncId;
  }

  const targetName = normalizeKey(incomingTrip.name);
  const targetDest = normalizeKey(incomingTrip.destination);
  if (!targetName || !targetDest) return null;

  const nameDestMatches = existingTrips.filter(
    (t) => normalizeKey(t.name) === targetName && normalizeKey(t.destination) === targetDest
  );
  if (nameDestMatches.length === 0) return null;

  const incomingStart = incomingTrip.startDate.trim();
  const exactDateMatches = incomingStart
    ? nameDestMatches.filter((t) => t.startDate.trim() === incomingStart)
    : [];

  if (exactDateMatches.length > 0) {
    return pickMostRecentTrip(exactDateMatches);
  }
  return pickMostRecentTrip(nameDestMatches);
}

export async function findMatchingTrip(payload: SharedTripPayload): Promise<Trip | null> {
  const existingTrips = await db.trips.toArray();
  return matchExistingTrip(payload.trip, existingTrips);
}

export function mergeTripMetadata(
  existing: Trip,
  incoming: SharedTripPayload['trip']
): Partial<Trip> {
  return {
    name: incoming.name.trim() || existing.name,
    destination: incoming.destination.trim() || existing.destination,
    startDate: incoming.startDate.trim() || existing.startDate,
    daysCount: Math.max(existing.daysCount, incoming.daysCount || 1),
    budgetTarget: incoming.budgetTarget > 0 ? incoming.budgetTarget : existing.budgetTarget,
    syncId: existing.syncId?.trim() || incoming.syncId?.trim() || generateSyncId(),
  };
}

export function planMembersMerge(
  existingMembers: Member[],
  incomingMembers: SharedTripPayload['members']
): {
  toAdd: Array<{ name: string; color: string }>;
  incomingIndexToExistingId: Map<number, number>;
  incomingIndexToNewOffset: Map<number, number>;
} {
  const existingByName = new Map<string, number>();
  for (const m of existingMembers) {
    const key = normalizeKey(m.name);
    if (key && m.id !== undefined && !existingByName.has(key)) {
      existingByName.set(key, m.id);
    }
  }

  const toAdd: Array<{ name: string; color: string }> = [];
  const addedOffsetByName = new Map<string, number>();
  const incomingIndexToExistingId = new Map<number, number>();
  const incomingIndexToNewOffset = new Map<number, number>();

  incomingMembers.forEach((m, idx) => {
    const key = normalizeKey(m.name);
    if (!key) return;

    const existingId = existingByName.get(key);
    if (existingId !== undefined) {
      incomingIndexToExistingId.set(idx, existingId);
      return;
    }

    const existingOffset = addedOffsetByName.get(key);
    if (existingOffset !== undefined) {
      incomingIndexToNewOffset.set(idx, existingOffset);
      return;
    }

    const offset = toAdd.length;
    toAdd.push({ name: m.name.trim(), color: m.color });
    addedOffsetByName.set(key, offset);
    incomingIndexToNewOffset.set(idx, offset);
  });

  return { toAdd, incomingIndexToExistingId, incomingIndexToNewOffset };
}

export function planActivitiesMerge(
  existingActivities: Activity[],
  incomingActivities: SharedTripPayload['activities'],
  tripId: number
): {
  toAdd: Array<Omit<Activity, 'id'>>;
  toUpdate: Array<{ id: number; changes: Partial<Activity> }>;
} {
  const usedExistingIds = new Set<number>();
  const toAdd: Array<Omit<Activity, 'id'>> = [];
  const toUpdate: Array<{ id: number; changes: Partial<Activity> }> = [];

  const maxSortByDay = new Map<number, number>();
  for (const act of existingActivities) {
    const cur = maxSortByDay.get(act.dayNumber) ?? -1;
    if (act.sortOrder > cur) maxSortByDay.set(act.dayNumber, act.sortOrder);
  }

  for (const inc of incomingActivities) {
    const incTitle = normalizeKey(inc.title);
    const incTime = inc.time.trim();
    const incLoc = normalizeKey(inc.location);

    let matched = existingActivities.find(
      (ex) =>
        ex.id !== undefined &&
        !usedExistingIds.has(ex.id) &&
        ex.dayNumber === inc.dayNumber &&
        normalizeKey(ex.title) === incTitle &&
        ex.time.trim() === incTime
    );

    if (!matched && incLoc) {
      matched = existingActivities.find(
        (ex) =>
          ex.id !== undefined &&
          !usedExistingIds.has(ex.id) &&
          ex.dayNumber === inc.dayNumber &&
          normalizeKey(ex.title) === incTitle &&
          normalizeKey(ex.location) === incLoc
      );
    }

    if (matched && matched.id !== undefined) {
      usedExistingIds.add(matched.id);
      const changes: Partial<Activity> = {};

      if (incTime && incTime !== matched.time.trim()) changes.time = incTime;
      if (inc.category && inc.category !== matched.category) changes.category = inc.category;
      if (inc.location.trim() && inc.location.trim() !== matched.location.trim()) {
        changes.location = inc.location.trim();
      }
      if (inc.mapsUrl && inc.mapsUrl !== matched.mapsUrl) changes.mapsUrl = inc.mapsUrl;
      if (typeof inc.lat === 'number' && inc.lat !== matched.lat) changes.lat = inc.lat;
      if (typeof inc.lng === 'number' && inc.lng !== matched.lng) changes.lng = inc.lng;
      if (inc.estimatedCost > 0 && inc.estimatedCost !== matched.estimatedCost) {
        changes.estimatedCost = inc.estimatedCost;
      }
      if (inc.notes.trim() && inc.notes.trim() !== matched.notes.trim()) {
        changes.notes = inc.notes.trim();
      }
      if (inc.completed && !matched.completed) {
        changes.completed = true;
      }

      if (Object.keys(changes).length > 0) {
        toUpdate.push({ id: matched.id, changes });
      }
    } else {
      const nextSort = (maxSortByDay.get(inc.dayNumber) ?? -1) + 1;
      maxSortByDay.set(inc.dayNumber, nextSort);
      toAdd.push({
        ...inc,
        tripId,
        sortOrder: nextSort,
      });
    }
  }

  return { toAdd, toUpdate };
}

export function planExpensesMerge(
  existingExpenses: Expense[],
  incomingExpenses: SharedTripPayload['expenses'],
  tripId: number,
  memberIdByIncomingIndex: Map<number, number>,
  fallbackMemberIds: number[]
): {
  toAdd: Array<Omit<Expense, 'id'>>;
  toUpdate: Array<{ id: number; changes: Partial<Expense> }>;
} {
  const usedExistingIds = new Set<number>();
  const toAdd: Array<Omit<Expense, 'id'>> = [];
  const toUpdate: Array<{ id: number; changes: Partial<Expense> }> = [];
  const defaultMemberId = fallbackMemberIds[0];

  for (const inc of incomingExpenses) {
    const paidByMemberId = memberIdByIncomingIndex.get(inc.paidByIndex) ?? defaultMemberId;
    const resolvedSplits = inc.splitIndices
      .map((idx) => memberIdByIncomingIndex.get(idx))
      .filter((id): id is number => id !== undefined);
    const splitAmongMemberIds = resolvedSplits.length > 0 ? resolvedSplits : fallbackMemberIds;

    const incTitle = normalizeKey(inc.title);
    const incDate = inc.date.trim();

    const matched = existingExpenses.find(
      (ex) =>
        ex.id !== undefined &&
        !usedExistingIds.has(ex.id) &&
        normalizeKey(ex.title) === incTitle &&
        ex.amount === inc.amount &&
        ex.date.trim() === incDate &&
        ex.paidByMemberId === paidByMemberId
    );

    if (matched && matched.id !== undefined) {
      usedExistingIds.add(matched.id);
      if ((!matched.dayNumber || matched.dayNumber <= 0) && typeof inc.dayNumber === 'number' && inc.dayNumber > 0) {
        toUpdate.push({ id: matched.id, changes: { dayNumber: inc.dayNumber } });
      }
    } else {
      toAdd.push({
        tripId,
        title: inc.title,
        category: inc.category,
        amount: inc.amount,
        paidByMemberId,
        splitAmongMemberIds,
        date: inc.date,
        ...(typeof inc.dayNumber === 'number' && inc.dayNumber > 0 ? { dayNumber: inc.dayNumber } : {}),
      });
    }
  }

  return { toAdd, toUpdate };
}

export function planPackingMerge(
  existingItems: PackingItem[],
  incomingItems: SharedTripPayload['packingItems'],
  tripId: number
): {
  toAdd: Array<Omit<PackingItem, 'id'>>;
  toUpdate: Array<{ id: number; changes: Partial<PackingItem> }>;
} {
  const usedExistingIds = new Set<number>();
  const toAdd: Array<Omit<PackingItem, 'id'>> = [];
  const toUpdate: Array<{ id: number; changes: Partial<PackingItem> }> = [];

  for (const inc of incomingItems) {
    const incText = normalizeKey(inc.text);
    if (!incText) continue;

    let matched = existingItems.find(
      (ex) =>
        ex.id !== undefined &&
        !usedExistingIds.has(ex.id) &&
        normalizeKey(ex.text) === incText &&
        ex.category === inc.category
    );
    if (!matched) {
      matched = existingItems.find(
        (ex) =>
          ex.id !== undefined &&
          !usedExistingIds.has(ex.id) &&
          normalizeKey(ex.text) === incText
      );
    }

    if (matched && matched.id !== undefined) {
      usedExistingIds.add(matched.id);
      if (inc.done && !matched.done) {
        toUpdate.push({ id: matched.id, changes: { done: true } });
      }
    } else {
      toAdd.push({ ...inc, tripId });
    }
  }

  return { toAdd, toUpdate };
}

export function planDocumentsMerge(
  existingDocs: TravelDocument[],
  incomingDocs: SharedTripPayload['documents'],
  tripId: number
): {
  toAdd: Array<Omit<TravelDocument, 'id'>>;
  toUpdate: Array<{ id: number; changes: Partial<TravelDocument> }>;
} {
  const usedExistingIds = new Set<number>();
  const toAdd: Array<Omit<TravelDocument, 'id'>> = [];
  const toUpdate: Array<{ id: number; changes: Partial<TravelDocument> }> = [];

  for (const inc of incomingDocs) {
    const incTitle = normalizeKey(inc.title);
    const incCode = normalizeKey(inc.bookingCode);
    const incSub = normalizeKey(inc.subtitle);

    let matched: TravelDocument | undefined;
    if (incCode) {
      matched = existingDocs.find(
        (ex) =>
          ex.id !== undefined &&
          !usedExistingIds.has(ex.id) &&
          normalizeKey(ex.bookingCode) === incCode &&
          (ex.category === inc.category || normalizeKey(ex.title) === incTitle)
      );
    }
    if (!matched) {
      matched = existingDocs.find(
        (ex) =>
          ex.id !== undefined &&
          !usedExistingIds.has(ex.id) &&
          normalizeKey(ex.title) === incTitle &&
          ex.category === inc.category &&
          (!incSub || normalizeKey(ex.subtitle) === incSub)
      );
    }

    if (matched && matched.id !== undefined) {
      usedExistingIds.add(matched.id);
      const changes: Partial<TravelDocument> = {};
      if (inc.bookingCode.trim() && inc.bookingCode.trim() !== matched.bookingCode.trim()) {
        changes.bookingCode = inc.bookingCode.trim();
      }
      if (inc.subtitle.trim() && inc.subtitle.trim() !== matched.subtitle.trim()) {
        changes.subtitle = inc.subtitle.trim();
      }
      if (inc.address?.trim() && inc.address.trim() !== (matched.address ?? '').trim()) {
        changes.address = inc.address.trim();
      }
      if (Object.keys(changes).length > 0) {
        toUpdate.push({ id: matched.id, changes });
      }
    } else {
      toAdd.push({
        ...inc,
        tripId,
        createdAt: Date.now(),
      });
    }
  }

  return { toAdd, toUpdate };
}

export async function importTripPayload(
  payload: SharedTripPayload,
  options: ImportTripOptions = {}
): Promise<ImportTripResult> {
  const mode = options.mode ?? 'merge';

  return db.transaction(
    'rw',
    [db.trips, db.members, db.activities, db.expenses, db.packingItems, db.documents],
    async () => {
      let existingTrip: Trip | null = null;
      if (mode === 'merge') {
        if (options.targetTripId !== undefined) {
          existingTrip = (await db.trips.get(options.targetTripId)) ?? null;
        } else {
          const allTrips = await db.trips.toArray();
          existingTrip = matchExistingTrip(payload.trip, allTrips);
        }
      }

      if (existingTrip?.id !== undefined) {
        const tripId = existingTrip.id;
        await db.trips.update(tripId, mergeTripMetadata(existingTrip, payload.trip));

        const [existingMembers, existingActivities, existingExpenses, existingPacking, existingDocs] =
          await Promise.all([
            db.members.where('tripId').equals(tripId).toArray(),
            db.activities.where('tripId').equals(tripId).toArray(),
            db.expenses.where('tripId').equals(tripId).toArray(),
            db.packingItems.where('tripId').equals(tripId).toArray(),
            db.documents.where('tripId').equals(tripId).toArray(),
          ]);

        // 1. Merge members
        const membersInput =
          payload.members.length > 0
            ? payload.members
            : existingMembers.length === 0
              ? [{ name: 'Saya', color: '#0D9488' }]
              : [];
        const memberPlan = planMembersMerge(existingMembers, membersInput);
        const newMemberIds =
          memberPlan.toAdd.length > 0
            ? await db.members.bulkAdd(
                memberPlan.toAdd.map((m) => ({ ...m, tripId })),
                { allKeys: true }
              )
            : [];

        const memberIdByIncomingIndex = new Map<number, number>(memberPlan.incomingIndexToExistingId);
        memberPlan.incomingIndexToNewOffset.forEach((offset, idx) => {
          const addedId = newMemberIds[offset];
          if (addedId !== undefined) memberIdByIncomingIndex.set(idx, addedId);
        });

        const allLocalMemberIds = [
          ...existingMembers.map((m) => m.id).filter((id): id is number => id !== undefined),
          ...newMemberIds,
        ];

        // 2. Merge activities
        const actPlan = planActivitiesMerge(existingActivities, payload.activities, tripId);
        if (actPlan.toAdd.length > 0) {
          await db.activities.bulkAdd(actPlan.toAdd);
        }
        for (const upd of actPlan.toUpdate) {
          await db.activities.update(upd.id, upd.changes);
        }

        // 3. Merge expenses
        const expPlan =
          allLocalMemberIds.length > 0
            ? planExpensesMerge(
                existingExpenses,
                payload.expenses,
                tripId,
                memberIdByIncomingIndex,
                allLocalMemberIds
              )
            : { toAdd: [], toUpdate: [] };
        if (expPlan.toAdd.length > 0) {
          await db.expenses.bulkAdd(expPlan.toAdd);
        }
        for (const upd of expPlan.toUpdate) {
          await db.expenses.update(upd.id, upd.changes);
        }

        // 4. Merge packing items
        const packPlan = planPackingMerge(existingPacking, payload.packingItems, tripId);
        if (packPlan.toAdd.length > 0) {
          await db.packingItems.bulkAdd(packPlan.toAdd);
        }
        for (const upd of packPlan.toUpdate) {
          await db.packingItems.update(upd.id, upd.changes);
        }

        // 5. Merge documents
        const docPlan = planDocumentsMerge(existingDocs, payload.documents, tripId);
        if (docPlan.toAdd.length > 0) {
          await db.documents.bulkAdd(docPlan.toAdd);
        }
        for (const upd of docPlan.toUpdate) {
          await db.documents.update(upd.id, upd.changes);
        }

        return {
          tripId,
          action: 'merged' as const,
          matchedTripName: existingTrip.name,
          stats: {
            addedMembers: memberPlan.toAdd.length,
            addedActivities: actPlan.toAdd.length,
            updatedActivities: actPlan.toUpdate.length,
            addedExpenses: expPlan.toAdd.length,
            addedPackingItems: packPlan.toAdd.length,
            addedDocuments: docPlan.toAdd.length,
          },
        };
      }

      // Create new trip
      const syncId =
        mode === 'create'
          ? generateSyncId()
          : payload.trip.syncId?.trim() || generateSyncId();

      const tripId = await db.trips.add({
        ...payload.trip,
        syncId,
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

      return {
        tripId,
        action: 'created' as const,
        stats: {
          addedMembers: membersInput.length,
          addedActivities: payload.activities.length,
          updatedActivities: 0,
          addedExpenses: payload.expenses.length,
          addedPackingItems: payload.packingItems.length,
          addedDocuments: payload.documents.length,
        },
      };
    }
  );
}

export function formatImportResultMessage(
  tripName: string,
  result: ImportTripResult,
  lang: LangCode
): string {
  if (result.action === 'created') {
    return lang === 'id'
      ? `Trip "${tripName}" berhasil disimpan!`
      : `Trip "${tripName}" imported!`;
  }

  const parts: string[] = [];
  if (result.stats.addedActivities > 0) {
    parts.push(
      lang === 'id'
        ? `+${result.stats.addedActivities} aktivitas`
        : `+${result.stats.addedActivities} activities`
    );
  }
  if (result.stats.updatedActivities > 0) {
    parts.push(
      lang === 'id'
        ? `${result.stats.updatedActivities} diperbarui`
        : `${result.stats.updatedActivities} updated`
    );
  }
  if (result.stats.addedExpenses > 0) {
    parts.push(
      lang === 'id'
        ? `+${result.stats.addedExpenses} pengeluaran`
        : `+${result.stats.addedExpenses} expenses`
    );
  }
  if (result.stats.addedPackingItems > 0) {
    parts.push(
      lang === 'id'
        ? `+${result.stats.addedPackingItems} packing`
        : `+${result.stats.addedPackingItems} packing`
    );
  }
  if (result.stats.addedDocuments > 0) {
    parts.push(
      lang === 'id'
        ? `+${result.stats.addedDocuments} dokumen`
        : `+${result.stats.addedDocuments} docs`
    );
  }
  if (result.stats.addedMembers > 0) {
    parts.push(
      lang === 'id'
        ? `+${result.stats.addedMembers} anggota`
        : `+${result.stats.addedMembers} members`
    );
  }

  if (parts.length === 0) {
    return lang === 'id'
      ? `Trip "${tripName}" sudah sinkron (tidak ada data baru).`
      : `Trip "${tripName}" is already up to date.`;
  }

  return lang === 'id'
    ? `Trip "${tripName}" digabungkan! (${parts.join(', ')})`
    : `Trip "${tripName}" merged! (${parts.join(', ')})`;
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
