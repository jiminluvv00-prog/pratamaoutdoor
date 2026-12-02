export type UserRole = 'kasir' | 'pemilik';

export interface AuthSession {
  username: string;
  role: UserRole;
  displayName: string;
  email: string;
  isDemo?: boolean;
}

export interface StaffAccount {
  id: string;
  username: string;
  email: string;
  displayName: string;
  role: UserRole;
  passwordHash: string;
  active: boolean;
  emailVerified: boolean;
  createdAt: string;
}

export type GearCategory =
  | 'Tenda'
  | 'Tas & Carrier'
  | 'Alat Masak'
  | 'Penerangan'
  | 'Perlengkapan Tidur & Santai';

export type DurationUnit = 'malam' | 'hari' | 'pcs';

export type GearCondition = 'Baik' | 'Perawatan' | 'Rusak';

export interface GearItem {
  id: number;
  name: string;
  category: GearCategory;
  price: number;
  unit: DurationUnit;
  isFlat?: boolean; // True for consumables like Gas Isi Ulang / Tukar
  stock: number;
  qrCode: string;
  condition: GearCondition;
  imageUrl: string;
  isActive?: boolean;
}

export type CartMap = Record<number, number>;

export type PaymentMethod = 'Lunas' | 'DP 50%';

export type IdentityType = 'KTP' | 'SIM' | 'KTM';

export type RentalStatus = 'Booking' | 'Sedang Disewa' | 'Selesai' | 'Terlambat';

export type ReturnCondition = 'Baik' | 'Terlambat' | 'Rusak/Hilang';

export type CheckoutFlowMode = 'pickup_now' | 'booking_later';

export interface RentalLineItem {
  itemId: number;
  name: string;
  qrCode: string;
  unitPrice: number;
  unit: DurationUnit;
  isFlat: boolean;
  qty: number;
  lineTotal: number;
}

export interface ReturnRecord {
  actualReturnDate: string;
  condition: ReturnCondition;
  lateDays: number;
  lateFine: number;
  damageCost: number;
  totalSettlementPaid: number;
  notes: string;
  processedAt: string;
}

export interface RentalTransaction {
  id: string; // e.g., PO-0001
  customerName: string;
  customerWa: string;
  identityType: IdentityType;
  identityNumber: string; // Always empty/redacted after checkout for privacy
  kasirName: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  days: number;
  lines: RentalLineItem[];
  subtotal: number;
  discount: number;
  total: number;
  paymentMethod: PaymentMethod;
  amountPaid: number;
  remainingBalance: number;
  status: RentalStatus;
  qrVerified: boolean;
  pickupVerifiedAt?: string;
  createdAt: string;
  returnRecord?: ReturnRecord;
}

export type PackageActivityType = 'camp' | 'hike' | 'family';

export interface RecommendedGearLine {
  itemId: number;
  qty: number;
  reason: string;
}

export interface PackageRecommendation {
  badgeLabel: string;
  title: string;
  people: number;
  days: number;
  activity: PackageActivityType;
  items: RecommendedGearLine[];
  subtotal: number;
  discount: number;
  estimatedTotal: number;
}
