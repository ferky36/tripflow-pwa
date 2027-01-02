import Dexie, { type Table } from 'dexie';
import type {
  Activity,
  Expense,
  Member,
  PackingItem,
  TravelDocument,
  Trip,
} from '../types/models';

export class TripFlowDatabase extends Dexie {
  trips!: Table<Trip, number>;
  activities!: Table<Activity, number>;
  members!: Table<Member, number>;
  expenses!: Table<Expense, number>;
  packingItems!: Table<PackingItem, number>;
  documents!: Table<TravelDocument, number>;

  constructor() {
    super('TripFlowOfflineDB');
    this.version(1).stores({
      trips: '++id, name, createdAt',
      activities: '++id, tripId, dayNumber, sortOrder, [tripId+dayNumber]',
      members: '++id, tripId',
      expenses: '++id, tripId, category, paidByMemberId',
      packingItems: '++id, tripId, category, done',
      documents: '++id, tripId, category, createdAt',
    });
    this.version(2).stores({
      trips: '++id, name, createdAt, syncId',
      activities: '++id, tripId, dayNumber, sortOrder, [tripId+dayNumber]',
      members: '++id, tripId',
      expenses: '++id, tripId, category, paidByMemberId',
      packingItems: '++id, tripId, category, done',
      documents: '++id, tripId, category, createdAt',
    });
  }
}

export const db = new TripFlowDatabase();

/**
 * Explicitly seeds a sample "Bali Escape 2026" trip ONLY when the user opts in
 * (e.g., tapping "Try sample trip" during onboarding). Never auto-called on startup.
 */
export async function seedSampleTrip(): Promise<number> {
  const existing = await db.trips.orderBy('createdAt').first();
  if (existing?.id) return existing.id;

  const today = new Date().toISOString().slice(0, 10);
  const tripId = await db.trips.add({
    name: 'Bali Escape 2026',
    destination: 'Bali',
    startDate: today,
    daysCount: 3,
    budgetTarget: 5000000,
    createdAt: Date.now(),
  });

  const [mAndi, mBudi, mCitra] = await db.members.bulkAdd(
    [
      { tripId, name: 'Andi', color: '#0D9488' },
      { tripId, name: 'Budi', color: '#EA580C' },
      { tripId, name: 'Citra', color: '#0284C7' },
    ],
    { allKeys: true }
  );

  await db.activities.bulkAdd([
    {
      tripId,
      dayNumber: 1,
      sortOrder: 0,
      time: '09:30',
      title: 'Tiba di Bandara Ngurah Rai',
      category: 'Transport',
      location: 'Bandara Internasional I Gusti Ngurah Rai, Tuban',
      lat: -8.7467,
      lng: 115.1667,
      estimatedCost: 250000,
      notes: 'Jemput driver Pak Made di pintu kedatangan domestik.',
    },
    {
      tripId,
      dayNumber: 1,
      sortOrder: 1,
      time: '12:30',
      title: 'Makan Siang di Bebek Tepi Sawah',
      category: 'Kuliner',
      location: 'Jl. Raya Goa Gajah, Ubud, Gianyar',
      lat: -8.5236,
      lng: 115.2768,
      estimatedCost: 360000,
      notes: 'Reservasi gazebo menghadap sawah atas nama Andi.',
    },
    {
      tripId,
      dayNumber: 1,
      sortOrder: 2,
      time: '15:00',
      title: 'Check-in Ubud Sanctuary Villa',
      category: 'Hotel',
      location: 'Monkey Forest Rd, Ubud',
      lat: -8.5152,
      lng: 115.2618,
      estimatedCost: 0,
      notes: 'Istirahat sore & berenang santai.',
    },
    {
      tripId,
      dayNumber: 2,
      sortOrder: 0,
      time: '08:00',
      title: 'Tegalalang Rice Terrace',
      category: 'Wisata',
      location: 'Tegalalang, Gianyar, Bali',
      lat: -8.4312,
      lng: 115.2793,
      estimatedCost: 150000,
      notes: 'Datang pagi biar masih sejuk dan cahaya bagus.',
    },
    {
      tripId,
      dayNumber: 2,
      sortOrder: 1,
      time: '13:00',
      title: 'Seafood & Kelapa Muda di Pantai Sanur',
      category: 'Kuliner',
      location: 'Pantai Sanur, Denpasar Selatan',
      lat: -8.6905,
      lng: 115.2634,
      estimatedCost: 320000,
      notes: 'Santai sore di tepi pantai.',
    },
    {
      tripId,
      dayNumber: 3,
      sortOrder: 0,
      time: '16:30',
      title: 'Pura Uluwatu & Tari Kecak',
      category: 'Wisata',
      location: 'Pecatu, Kuta Selatan, Badung',
      lat: -8.8291,
      lng: 115.0849,
      estimatedCost: 450000,
      notes: 'Beli tiket Kecak jam 16:00 sebelum matahari terbenam.',
    },
  ]);

  const allMembers = [mAndi, mBudi, mCitra];
  await db.expenses.bulkAdd([
    {
      tripId,
      title: 'Ubud Sanctuary Villa (2 Malam)',
      category: 'Akomodasi',
      amount: 1850000,
      paidByMemberId: mAndi,
      splitAmongMemberIds: allMembers,
      date: today,
    },
    {
      tripId,
      title: 'Sewa Mobil + Driver 3 Hari',
      category: 'Transport',
      amount: 650000,
      paidByMemberId: mAndi,
      splitAmongMemberIds: allMembers,
      date: today,
    },
    {
      tripId,
      title: 'Makan Siang Bebek Tepi Sawah',
      category: 'Kuliner',
      amount: 480000,
      paidByMemberId: mBudi,
      splitAmongMemberIds: allMembers,
      date: today,
    },
    {
      tripId,
      title: 'Tiket Tari Kecak (3 Orang)',
      category: 'Aktivitas',
      amount: 470000,
      paidByMemberId: mCitra,
      splitAmongMemberIds: allMembers,
      date: today,
    },
  ]);

  await db.packingItems.bulkAdd([
    { tripId, text: 'KTP & Boarding Pass', category: 'Dokumen', done: true },
    { tripId, text: 'Powerbank & Kabel Charger', category: 'Elektronik', done: true },
    { tripId, text: 'Sunblock SPF 50+', category: 'Pribadi', done: true },
    { tripId, text: 'Kacamata Hitam', category: 'Pakaian', done: true },
    { tripId, text: 'Obat Pribadi & Tolak Angin', category: 'Kesehatan', done: false },
    { tripId, text: 'Sandal Pantai', category: 'Pakaian', done: false },
  ]);

  await db.documents.bulkAdd([
    {
      tripId,
      title: 'Garuda Indonesia GA-404',
      category: 'Penerbangan',
      bookingCode: 'K8X9PQ',
      subtitle: 'CGK → DPS • 08:15 WIB',
      address: 'Terminal 3 Bandara Soekarno-Hatta',
      createdAt: Date.now() - 1000,
    },
    {
      tripId,
      title: 'Ubud Sanctuary Villa',
      category: 'Hotel',
      bookingCode: 'UBD-9921',
      subtitle: 'Check-in 14:00 • 2 Malam',
      address: 'Jl. Monkey Forest No. 45, Ubud, Bali',
      createdAt: Date.now(),
    },
  ]);

  return tripId;
}

export async function deleteTripCascade(tripId: number): Promise<void> {
  await db.transaction(
    'rw',
    [db.trips, db.activities, db.members, db.expenses, db.packingItems, db.documents],
    async () => {
      await db.activities.where('tripId').equals(tripId).delete();
      await db.members.where('tripId').equals(tripId).delete();
      await db.expenses.where('tripId').equals(tripId).delete();
      await db.packingItems.where('tripId').equals(tripId).delete();
      await db.documents.where('tripId').equals(tripId).delete();
      await db.trips.delete(tripId);
    }
  );
}
