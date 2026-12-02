import { STORE_INFO } from '../data/seedData';
import {
  CartMap,
  GearItem,
  PackageActivityType,
  PackageRecommendation,
  PaymentMethod,
  RecommendedGearLine,
  RentalLineItem,
  RentalTransaction,
  ReturnCondition,
} from '../types/erp';

export function formatRupiah(amount: number): string {
  const rounded = Math.round(amount);
  const absFormatted = Math.abs(rounded).toLocaleString('id-ID');
  return rounded < 0 ? `-Rp ${absFormatted}` : `Rp ${absFormatted}`;
}

export function formatLocalIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseLocalIsoDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d);
}

export function getTodayIso(date: Date = new Date()): string {
  return formatLocalIsoDate(date);
}

export function getOffsetIso(daysOffset: number, baseDate: Date | string = new Date()): string {
  const origin =
    typeof baseDate === 'string'
      ? parseLocalIsoDate(baseDate)
      : new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  origin.setDate(origin.getDate() + daysOffset);
  return formatLocalIsoDate(origin);
}

export function calculateRentalDays(startDate: string, endDate: string): number {
  if (!startDate || !endDate) return 1;
  const start = parseLocalIsoDate(startDate);
  const end = parseLocalIsoDate(endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 1;
  const diff = Math.round((end.getTime() - start.getTime()) / 86400000);
  return Math.max(1, diff);
}

/**
 * Checks whether two date ranges [aStart, aEnd] and [bStart, bEnd] overlap.
 * Returns/checkouts on the exact hand-off boundary (aEnd <= bStart or bEnd <= aStart)
 * are treated as non-overlapping unless same-day single day rental.
 */
export function datesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): boolean {
  if (!aStart || !aEnd || !bStart || !bEnd) return true;
  if (aStart === bStart) return true;
  return aStart < bEnd && bStart < aEnd;
}

export function calculateBookedQuantityForRange(
  itemId: number,
  startDate: string,
  endDate: string,
  transactions: RentalTransaction[]
): number {
  let booked = 0;
  for (const tx of transactions) {
    if (tx.status === 'Selesai') continue;
    if (!datesOverlap(startDate, endDate, tx.startDate, tx.endDate)) continue;
    for (const line of tx.lines) {
      if (line.itemId === itemId) {
        booked += line.qty;
      }
    }
  }
  return booked;
}

export function calculateAvailableStockForRange(
  item: GearItem,
  startDate: string,
  endDate: string,
  transactions: RentalTransaction[],
  cart: CartMap = {}
): number {
  if (item.condition !== 'Baik' || item.isActive === false) return 0;
  const booked = calculateBookedQuantityForRange(
    item.id,
    startDate,
    endDate,
    transactions
  );
  const inCart = cart[item.id] ?? 0;
  return Math.max(0, item.stock - booked - inCart);
}

export function calculateAvailableBeforeCart(
  item: GearItem,
  startDate: string,
  endDate: string,
  transactions: RentalTransaction[]
): number {
  if (item.condition !== 'Baik' || item.isActive === false) return 0;
  const booked = calculateBookedQuantityForRange(
    item.id,
    startDate,
    endDate,
    transactions
  );
  return Math.max(0, item.stock - booked);
}

export interface CartCalculationResult {
  lines: RentalLineItem[];
  days: number;
  subtotal: number;
  discount: number;
  total: number;
  amountPaid: number;
  remainingBalance: number;
  amountNeededForDiscount: number;
  totalUnits: number;
}

export function calculateCartTotals(
  cart: CartMap,
  items: GearItem[],
  days: number,
  paymentMethod: PaymentMethod
): CartCalculationResult {
  const safeDays = Math.max(1, days);
  const itemMap = new Map(items.map((it) => [it.id, it]));
  const lines: RentalLineItem[] = [];

  for (const [idStr, qty] of Object.entries(cart)) {
    const itemId = Number(idStr);
    if (!qty || qty <= 0) continue;
    const item = itemMap.get(itemId);
    if (!item) continue;
    const lineTotal = item.price * qty * (item.isFlat ? 1 : safeDays);
    lines.push({
      itemId: item.id,
      name: item.name,
      qrCode: item.qrCode,
      unitPrice: item.price,
      unit: item.unit,
      isFlat: Boolean(item.isFlat),
      qty,
      lineTotal,
    });
  }

  const subtotal = lines.reduce((sum, l) => sum + l.lineTotal, 0);
  const discount =
    subtotal > STORE_INFO.discountThreshold
      ? Math.round(subtotal * STORE_INFO.discountRate)
      : 0;
  const total = Math.max(0, subtotal - discount);
  const amountPaid =
    paymentMethod === 'DP 50%' ? Math.round(total * STORE_INFO.dpRate) : total;
  const remainingBalance = Math.max(0, total - amountPaid);
  const amountNeededForDiscount = Math.max(
    0,
    STORE_INFO.discountThreshold + 1 - subtotal
  );
  const totalUnits = lines.reduce((sum, l) => sum + l.qty, 0);

  return {
    lines,
    days: safeDays,
    subtotal,
    discount,
    total,
    amountPaid,
    remainingBalance,
    amountNeededForDiscount,
    totalUnits,
  };
}

export interface ReturnSettlementCalc {
  lateDays: number;
  dailyGearRate: number;
  lateFine: number;
  damageCost: number;
  remainingBalance: number;
  totalDue: number;
  suggestedCondition: ReturnCondition;
}

export function reconcileCartWithAvailability(
  cart: CartMap,
  items: GearItem[],
  startDate: string,
  endDate: string,
  transactions: RentalTransaction[]
): { nextCart: CartMap; changed: boolean } {
  const itemMap = new Map(items.map((it) => [it.id, it]));
  const nextCart: CartMap = {};
  let changed = false;

  for (const [idStr, qty] of Object.entries(cart)) {
    const itemId = Number(idStr);
    const gear = itemMap.get(itemId);
    if (!gear || qty <= 0) {
      if (qty !== undefined) changed = true;
      continue;
    }
    const maxAvail = calculateAvailableBeforeCart(gear, startDate, endDate, transactions);
    const clamped = Math.min(qty, maxAvail);
    if (clamped !== qty) {
      changed = true;
    }
    if (clamped > 0) {
      nextCart[itemId] = clamped;
    }
  }

  return { nextCart, changed };
}

export function getEffectiveRentalStatus(
  tx: RentalTransaction,
  todayIso: string = getTodayIso()
): RentalTransaction['status'] {
  if (tx.status === 'Selesai') return 'Selesai';
  if (tx.status === 'Booking') return 'Booking';
  if (calculateLateDays(tx.endDate, todayIso) > 0) return 'Terlambat';
  return tx.status;
}

export function areAllLinesQrVerified(
  lines: RentalLineItem[],
  verifiedIds: number[],
  exceptionIds: number[] = []
): boolean {
  if (lines.length === 0) return false;
  return lines.every(
    (line) => verifiedIds.includes(line.itemId) || exceptionIds.includes(line.itemId)
  );
}

export function calculateLateDays(
  plannedEndDate: string,
  actualReturnDate: string
): number {
  if (!plannedEndDate || !actualReturnDate) return 0;
  const planned = parseLocalIsoDate(plannedEndDate);
  const actual = parseLocalIsoDate(actualReturnDate);
  if (Number.isNaN(planned.getTime()) || Number.isNaN(actual.getTime())) return 0;
  const diff = Math.round((actual.getTime() - planned.getTime()) / 86400000);
  return Math.max(0, diff);
}

export function calculateReturnSettlement(
  tx: RentalTransaction,
  actualReturnDate: string,
  damageCost: number,
  overrideCondition?: ReturnCondition
): ReturnSettlementCalc {
  const lateDays = calculateLateDays(tx.endDate, actualReturnDate);
  const dailyGearRate = tx.lines.reduce(
    (sum, line) => sum + (line.isFlat ? 0 : line.unitPrice * line.qty),
    0
  );
  const lateFine = lateDays * dailyGearRate;
  const safeDamage = Math.max(0, Math.round(damageCost || 0));
  const totalDue = tx.remainingBalance + lateFine + safeDamage;

  let suggestedCondition: ReturnCondition = 'Baik';
  if (safeDamage > 0) {
    suggestedCondition = 'Rusak/Hilang';
  } else if (lateDays > 0) {
    suggestedCondition = 'Terlambat';
  }
  if (overrideCondition) {
    suggestedCondition = overrideCondition;
  }

  return {
    lateDays,
    dailyGearRate,
    lateFine,
    damageCost: safeDamage,
    remainingBalance: tx.remainingBalance,
    totalDue,
    suggestedCondition,
  };
}

export function generatePackageRecommendation(
  peopleInput: number,
  daysInput: number,
  activity: PackageActivityType,
  catalog: GearItem[]
): PackageRecommendation {
  const p = Math.max(1, Math.min(30, Math.round(peopleInput || 1)));
  const d = Math.max(1, Math.min(14, Math.round(daysInput || 1)));
  const groupsOf4 = Math.ceil(p / 4);
  const items: RecommendedGearLine[] = [];

  const push = (itemId: number, qty: number, reason: string) => {
    if (qty > 0) {
      items.push({ itemId, qty, reason });
    }
  };

  if (p <= 2) {
    push(
      2,
      1,
      'Tenda Ultra Light 2P ideal untuk 1–2 orang, ringkas dan cepat dipasang.'
    );
  } else {
    push(
      1,
      groupsOf4,
      `Kapasitas 4 orang per tenda LWY Compass (${groupsOf4} unit untuk ${p} peserta).`
    );
  }

  push(8, p, `1 matras per peserta (${p} orang) agar istirahat tetap hangat & nyaman.`);
  push(4, groupsOf4, `1 Kompor Bunga untuk setiap kelompok maksimal 4 orang.`);
  push(5, groupsOf4, `Nesting serbaguna untuk memasak dan makan bersama.`);
  push(
    6,
    Math.max(1, Math.ceil(d / 2)) * groupsOf4,
    `Estimasi 1 kaleng gas isi ulang per 2 hari untuk tiap kompor.`
  );

  if (activity === 'hike') {
    push(15, p, `1 Head Lamp wajib per pendaki untuk jalur gelap & summit attack.`);
    push(13, 1, `Lampu Tenda Kotak Mini hemat ruang untuk penerangan dalam tenda.`);
    push(3, p, `Tas Carrier Consina 65L per pendaki untuk beban logistik gunung.`);
    push(12, p, `Tracking Pole mengurangi beban lutut saat tanjakan & turunan.`);
  } else if (activity === 'family') {
    push(15, Math.min(p, 2), `Head Lamp cadangan untuk kebutuhan malam di area camp.`);
    push(14, groupsOf4, `Lampu Tenda Bulat Mini menerangi area kumpul keluarga lebih luas.`);
    push(7, 1, `Flysheet 3×4 sebagai kanopi pelindung hujan dan panas matahari.`);
    push(11, Math.min(p, 6), `Kursi Lipat nyaman untuk anggota keluarga di luar tenda.`);
    push(10, Math.max(1, Math.floor(p / 4)), `Meja Lipat untuk makan dan menaruh perlengkapan dapur.`);
    push(9, 1, `Hammock tambahan untuk bersantai di area pepohonan.`);
  } else {
    push(15, Math.min(p, 2), `Head Lamp cadangan saat aktivitas malam di luar tenda.`);
    push(13, 1, `Lampu Tenda Kotak Mini untuk penerangan dalam tenda.`);
    push(7, 1, `Flysheet 3×4 sebagai area teduh dan pelindung hujan.`);
    push(11, Math.min(p, 4), `Kursi Lipat untuk bersantai di area camp.`);
    if (p >= 3) {
      push(10, 1, `Meja Lipat praktis untuk makan bersama kelompok.`);
    }
  }

  const catalogMap = new Map(catalog.map((it) => [it.id, it]));
  const subtotal = items.reduce((sum, rec) => {
    const it = catalogMap.get(rec.itemId);
    if (!it) return sum;
    return sum + it.price * rec.qty * (it.isFlat ? 1 : d);
  }, 0);
  const discount =
    subtotal > STORE_INFO.discountThreshold
      ? Math.round(subtotal * STORE_INFO.discountRate)
      : 0;

  const badgeLabel =
    p <= 2
      ? 'Paket Duo Hemat'
      : p <= 4
      ? 'Paket Kelompok 4 Orang'
      : 'Paket Rombongan';

  const activityLabel =
    activity === 'hike'
      ? 'Pendakian Gunung'
      : activity === 'family'
      ? 'Camping Keluarga'
      : 'Camping Santai';

  return {
    badgeLabel,
    title: `${p} Orang · ${d} Hari · ${activityLabel}`,
    people: p,
    days: d,
    activity,
    items,
    subtotal,
    discount,
    estimatedTotal: Math.max(0, subtotal - discount),
  };
}

export function parseQrScanPayload(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as { code?: unknown; qrCode?: unknown };
      const extracted =
        typeof parsed.code === 'string'
          ? parsed.code
          : typeof parsed.qrCode === 'string'
          ? parsed.qrCode
          : '';
      if (extracted.trim()) {
        return extracted.trim().toUpperCase();
      }
    } catch {
      // Fall through to plain code handling
    }
  }
  return trimmed.toUpperCase();
}

export function findActiveRentalsByQr(
  transactions: RentalTransaction[],
  rawQr: string
): RentalTransaction[] {
  const code = parseQrScanPayload(rawQr);
  if (!code) return [];
  return transactions.filter((tx) => {
    if (tx.status === 'Selesai') return false;
    if (tx.id.toUpperCase() === code) return true;
    return tx.lines.some((line) => line.qrCode.toUpperCase() === code);
  });
}

export function normalizeWhatsAppNumber(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return STORE_INFO.whatsappIntl;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('62')) return digits;
  return `62${digits}`;
}

export function buildWhatsAppReceiptMessage(tx: RentalTransaction): string {
  const linesText = tx.lines
    .map((l) => `• ${l.qty}x ${l.name} (${formatRupiah(l.lineTotal)})`)
    .join('\n');
  const statusPay =
    tx.paymentMethod === 'DP 50%'
      ? `DP 50% Dibayar: ${formatRupiah(tx.amountPaid)}\nSisa Pelunasan Saat Kembali: ${formatRupiah(tx.remainingBalance)}`
      : `Status Bayar: LUNAS (${formatRupiah(tx.amountPaid)})`;
  const pickupNote =
    tx.status === 'Booking'
      ? `Status: *BOOKING / RESERVASI* (Verifikasi QR dilakukan saat pengambilan barang)`
      : `Status: *SEDANG DISEWA* (Unit terverifikasi QR serah terima)`;

  return [
    `*NOTA SEWA DIGITAL – ${STORE_INFO.name.toUpperCase()}*`,
    `No. Nota: *${tx.id}*`,
    pickupNote,
    `Penyewa: ${tx.customerName} (Jaminan ${tx.identityType} Terverifikasi)`,
    `Periode: ${tx.startDate} s/d ${tx.endDate} (${tx.days} hari/malam)`,
    ``,
    `*Daftar Alat:*`,
    linesText,
    ``,
    `Subtotal: ${formatRupiah(tx.subtotal)}`,
    tx.discount > 0 ? `Diskon 10%: -${formatRupiah(tx.discount)}` : null,
    `*Total Sewa: ${formatRupiah(tx.total)}*`,
    statusPay,
    ``,
    `Terima kasih telah menyewa di ${STORE_INFO.name} (${STORE_INFO.igHandle}). Harap kembalikan tepat waktu & dalam kondisi baik.`,
  ]
    .filter((v) => v !== null)
    .join('\n');
}
