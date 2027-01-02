export type LangCode = 'id' | 'en';
export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';
export type CurrencyCode = 'IDR' | 'USD' | 'JPY' | 'SGD' | 'EUR' | 'MYR' | 'THB';
export type ActivityCategory = 'Wisata' | 'Kuliner' | 'Transport' | 'Hotel' | 'Belanja' | 'Lainnya';
export type ExpenseCategory = 'Akomodasi' | 'Kuliner' | 'Transport' | 'Aktivitas' | 'Belanja' | 'Lainnya';
export type DocCategory = 'Penerbangan' | 'Hotel' | 'Transport' | 'Tiket Wisata' | 'Lainnya';
export type PackingCategory = 'Dokumen' | 'Pakaian' | 'Elektronik' | 'Kesehatan' | 'Pribadi' | 'Umum';
export type TabId = 'timeline' | 'map' | 'budget' | 'docs' | 'generator';
export type SplitMode = 'equal' | 'exact' | 'itemized';
export type DiscountType = 'amount' | 'percent';

export interface ExpenseItem {
  id: string;
  name: string;
  price: number; // IDR base
  discountType?: DiscountType;
  discountValue?: number;
  memberIds: number[];
}

export interface Trip {
  id?: number;
  syncId?: string;
  name: string;
  destination: string;
  startDate: string; // YYYY-MM-DD
  daysCount: number;
  budgetTarget: number; // stored in IDR base
  createdAt: number;
}

export interface Activity {
  id?: number;
  tripId: number;
  dayNumber: number;
  sortOrder: number;
  time: string; // HH:mm
  title: string;
  category: ActivityCategory;
  location: string;
  mapsUrl?: string;
  photoUrl?: string;
  lat?: number;
  lng?: number;
  estimatedCost: number; // IDR base
  notes: string;
  completed?: boolean;
}

export interface Member {
  id?: number;
  tripId: number;
  name: string;
  color: string;
}

export interface Expense {
  id?: number;
  tripId: number;
  title: string;
  category: ExpenseCategory;
  amount: number; // IDR base
  paidByMemberId: number;
  splitAmongMemberIds: number[];
  splitMode?: SplitMode;
  exactShares?: Record<number, number>;
  items?: ExpenseItem[];
  taxPercent?: number;
  servicePercent?: number;
  discountAmount?: number; // IDR base (resolved / legacy)
  discountType?: DiscountType;
  discountValue?: number;
  date: string;
  dayNumber?: number; // 0/undefined = Umum / Pra-Trip, 1..N = Hari ke-N
  activityId?: number; // optional link to Schedule activity
  settled?: boolean;
}

export interface PackingItem {
  id?: number;
  tripId: number;
  text: string;
  category: PackingCategory;
  done: boolean;
}

export interface TravelDocument {
  id?: number;
  tripId: number;
  title: string;
  category: DocCategory;
  bookingCode: string;
  subtitle: string;
  address?: string;
  fileName?: string;
  mimeType?: string;
  fileBlob?: Blob;
  createdAt: number;
}

export interface SharedTripPayload {
  v: 1;
  trip: Omit<Trip, 'id' | 'createdAt'>;
  members: Array<{ name: string; color: string }>;
  activities: Array<Omit<Activity, 'id' | 'tripId'>>;
  expenses: Array<{
    title: string;
    category: ExpenseCategory;
    amount: number;
    paidByIndex: number;
    splitIndices: number[];
    date: string;
    dayNumber?: number;
  }>;
  packingItems: Array<Omit<PackingItem, 'id' | 'tripId'>>;
  documents: Array<{
    title: string;
    category: DocCategory;
    bookingCode: string;
    subtitle: string;
    address?: string;
  }>;
}
