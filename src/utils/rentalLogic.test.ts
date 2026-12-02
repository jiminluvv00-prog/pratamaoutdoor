import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_GEAR_ITEMS } from '../data/seedData';
import { RentalTransaction } from '../types/erp';
import {
  areAllLinesQrVerified,
  buildWhatsAppReceiptMessage,
  calculateAvailableStockForRange,
  calculateCartTotals,
  calculateLateDays,
  calculateRentalDays,
  calculateReturnSettlement,
  datesOverlap,
  findActiveRentalsByQr,
  generatePackageRecommendation,
  getEffectiveRentalStatus,
  getOffsetIso,
  getTodayIso,
  parseQrScanPayload,
  reconcileCartWithAvailability,
} from './rentalLogic';

test('calculateRentalDays enforces minimum 1 day', () => {
  assert.equal(calculateRentalDays('2026-11-29', '2026-11-29'), 1);
  assert.equal(calculateRentalDays('2026-11-29', '2026-11-28'), 1);
  assert.equal(calculateRentalDays('2026-11-29', '2026-12-01'), 2);
});

test('datesOverlap detects conflicting bookings and allows back-to-back handoff', () => {
  assert.equal(datesOverlap('2026-11-10', '2026-11-12', '2026-11-11', '2026-11-13'), true);
  assert.equal(datesOverlap('2026-11-10', '2026-11-12', '2026-11-12', '2026-11-14'), false);
  assert.equal(datesOverlap('2026-11-10', '2026-11-10', '2026-11-10', '2026-11-11'), true);
});

test('calculateAvailableStockForRange locks stock for Booking and Sedang Disewa and ignores Selesai', () => {
  const tent = SEED_GEAR_ITEMS[0]; // Tenda LWY Compass 4P, stock 5
  const mockTxs: RentalTransaction[] = [
    {
      id: 'PO-0001',
      customerName: 'A',
      customerWa: '0812',
      identityType: 'KTP',
      identityNumber: '123',
      kasirName: 'Kasir',
      startDate: '2026-11-20',
      endDate: '2026-11-22',
      days: 2,
      lines: [
        {
          itemId: 1,
          name: tent.name,
          qrCode: tent.qrCode,
          unitPrice: tent.price,
          unit: tent.unit,
          isFlat: false,
          qty: 2,
          lineTotal: 220000,
        },
      ],
      subtotal: 220000,
      discount: 22000,
      total: 198000,
      paymentMethod: 'Lunas',
      amountPaid: 198000,
      remainingBalance: 0,
      status: 'Sedang Disewa',
      qrVerified: true,
      createdAt: '2026-11-20T00:00:00Z',
    },
    {
      id: 'PO-0003',
      customerName: 'C',
      customerWa: '0814',
      identityType: 'SIM',
      identityNumber: '789',
      kasirName: 'Kasir',
      startDate: '2026-11-20',
      endDate: '2026-11-22',
      days: 2,
      lines: [
        {
          itemId: 1,
          name: tent.name,
          qrCode: tent.qrCode,
          unitPrice: tent.price,
          unit: tent.unit,
          isFlat: false,
          qty: 1,
          lineTotal: 110000,
        },
      ],
      subtotal: 110000,
      discount: 11000,
      total: 99000,
      paymentMethod: 'DP 50%',
      amountPaid: 49500,
      remainingBalance: 49500,
      status: 'Booking',
      qrVerified: false,
      createdAt: '2026-11-20T00:00:00Z',
    },
    {
      id: 'PO-0002',
      customerName: 'B',
      customerWa: '0813',
      identityType: 'KTP',
      identityNumber: '456',
      kasirName: 'Kasir',
      startDate: '2026-11-20',
      endDate: '2026-11-22',
      days: 2,
      lines: [
        {
          itemId: 1,
          name: tent.name,
          qrCode: tent.qrCode,
          unitPrice: tent.price,
          unit: tent.unit,
          isFlat: false,
          qty: 2,
          lineTotal: 220000,
        },
      ],
      subtotal: 220000,
      discount: 22000,
      total: 198000,
      paymentMethod: 'Lunas',
      amountPaid: 198000,
      remainingBalance: 0,
      status: 'Selesai',
      qrVerified: true,
      createdAt: '2026-11-20T00:00:00Z',
    },
  ];

  // Overlapping date: 2 (Sedang Disewa) + 1 (Booking) + 1 (in cart) = 4 locked -> 5 - 4 = 1
  assert.equal(
    calculateAvailableStockForRange(tent, '2026-11-21', '2026-11-23', mockTxs, { 1: 1 }),
    1
  );
  // Non-overlapping date -> full stock 5
  assert.equal(
    calculateAvailableStockForRange(tent, '2026-11-25', '2026-11-27', mockTxs, {}),
    5
  );
});

test('calculateCartTotals applies 10% discount only above Rp 100.000, handles flat consumables and DP 50%', () => {
  const result = calculateCartTotals({ 1: 1, 6: 1 }, SEED_GEAR_ITEMS, 2, 'DP 50%');
  assert.equal(result.subtotal, 120000);
  assert.equal(result.discount, 12000);
  assert.equal(result.total, 108000);
  assert.equal(result.amountPaid, 54000);
  assert.equal(result.remainingBalance, 54000);
  assert.equal(result.amountNeededForDiscount, 0);

  const boundary = calculateCartTotals({ 1: 1, 2: 1 }, SEED_GEAR_ITEMS, 1, 'Lunas');
  assert.equal(boundary.subtotal, 100000);
  assert.equal(boundary.discount, 0);
  assert.equal(boundary.amountNeededForDiscount, 1);
  assert.equal(boundary.total, 100000);
  assert.equal(boundary.amountPaid, 100000);
  assert.equal(boundary.remainingBalance, 0);
});

test('calculateReturnSettlement computes late days, daily fine, damage cost, and remaining DP', () => {
  const mockTx: RentalTransaction = {
    id: 'PO-0010',
    customerName: 'Kevin Mamahit',
    customerWa: '0821',
    identityType: 'KTP',
    identityNumber: '7171',
    kasirName: 'Kasir',
    startDate: '2026-11-10',
    endDate: '2026-11-12',
    days: 2,
    lines: [
      {
        itemId: 1,
        name: 'Tenda LWY Compass 4P',
        qrCode: 'PO-TND-001',
        unitPrice: 55000,
        unit: 'malam',
        isFlat: false,
        qty: 1,
        lineTotal: 110000,
      },
      {
        itemId: 6,
        name: 'Gas Isi Ulang / Tukar',
        qrCode: 'PO-MSK-006',
        unitPrice: 10000,
        unit: 'pcs',
        isFlat: true,
        qty: 1,
        lineTotal: 10000,
      },
    ],
    subtotal: 120000,
    discount: 12000,
    total: 108000,
    paymentMethod: 'DP 50%',
    amountPaid: 54000,
    remainingBalance: 54000,
    status: 'Sedang Disewa',
    qrVerified: true,
    createdAt: '2026-11-10T00:00:00Z',
  };

  assert.equal(calculateLateDays('2026-11-12', '2026-11-14'), 2);
  const settlement = calculateReturnSettlement(mockTx, '2026-11-14', 25000);
  assert.equal(settlement.lateDays, 2);
  assert.equal(settlement.dailyGearRate, 55000);
  assert.equal(settlement.lateFine, 110000);
  assert.equal(settlement.damageCost, 25000);
  assert.equal(settlement.totalDue, 54000 + 110000 + 25000);
  assert.equal(settlement.suggestedCondition, 'Rusak/Hilang');
});

test('areAllLinesQrVerified enforces QR scan or explicit exception for every item line', () => {
  const lines = calculateCartTotals({ 1: 1, 8: 2 }, SEED_GEAR_ITEMS, 2, 'Lunas').lines;
  assert.equal(areAllLinesQrVerified(lines, []), false);
  assert.equal(areAllLinesQrVerified(lines, [1]), false);
  assert.equal(areAllLinesQrVerified(lines, [1, 8]), true);
  assert.equal(areAllLinesQrVerified(lines, [1], [8]), true);
  assert.equal(areAllLinesQrVerified([], [1]), false);
});

test('generatePackageRecommendation selects appropriate tents and gear by party size & activity', () => {
  const hike = generatePackageRecommendation(2, 2, 'hike', SEED_GEAR_ITEMS);
  assert.equal(hike.badgeLabel, 'Paket Duo Hemat');
  assert.ok(hike.items.some((i) => i.itemId === 2 && i.qty === 1));
  assert.ok(hike.items.some((i) => i.itemId === 3 && i.qty === 2));
  assert.ok(hike.items.some((i) => i.itemId === 12 && i.qty === 2));

  const camp = generatePackageRecommendation(5, 3, 'camp', SEED_GEAR_ITEMS);
  assert.equal(camp.badgeLabel, 'Paket Rombongan');
  assert.ok(camp.items.some((i) => i.itemId === 1 && i.qty === 2));
  assert.ok(camp.items.some((i) => i.itemId === 8 && i.qty === 5));
});

test('local date helpers format and offset calendar days without UTC shift', () => {
  const localLateNight = new Date(2026, 10, 30, 0, 36, 0);
  assert.equal(getTodayIso(localLateNight), '2026-11-30');
  assert.equal(getOffsetIso(2, '2026-11-30'), '2026-12-02');
  assert.equal(getOffsetIso(3, localLateNight), '2026-12-03');
});

test('reconcileCartWithAvailability clamps cart items when stock or item condition changes', () => {
  const items = SEED_GEAR_ITEMS.map((it) =>
    it.id === 1 ? { ...it, stock: 2 } : it.id === 2 ? { ...it, condition: 'Perawatan' as const } : it
  );
  const { nextCart, changed } = reconcileCartWithAvailability(
    { 1: 4, 2: 1, 999: 2 },
    items,
    '2026-11-30',
    '2026-12-02',
    []
  );
  assert.equal(changed, true);
  assert.deepEqual(nextCart, { 1: 2 });
});

test('getEffectiveRentalStatus flags overdue Sedang Disewa as Terlambat while keeping Booking distinct', () => {
  const baseTx: RentalTransaction = {
    id: 'PO-0099',
    customerName: 'Uji',
    customerWa: '0821',
    identityType: 'KTP',
    identityNumber: '123',
    kasirName: 'Kasir',
    startDate: '2026-11-25',
    endDate: '2026-11-27',
    days: 2,
    lines: [],
    subtotal: 0,
    discount: 0,
    total: 0,
    paymentMethod: 'Lunas',
    amountPaid: 0,
    remainingBalance: 0,
    status: 'Sedang Disewa',
    qrVerified: true,
    createdAt: '2026-11-25T00:00:00Z',
  };
  assert.equal(getEffectiveRentalStatus(baseTx, '2026-11-27'), 'Sedang Disewa');
  assert.equal(getEffectiveRentalStatus(baseTx, '2026-11-28'), 'Terlambat');
  assert.equal(
    getEffectiveRentalStatus({ ...baseTx, status: 'Booking' }, '2026-11-28'),
    'Booking'
  );
  assert.equal(
    getEffectiveRentalStatus({ ...baseTx, status: 'Selesai' }, '2026-11-30'),
    'Selesai'
  );
});

test('parseQrScanPayload and findActiveRentalsByQr support Booking and Sedang Disewa', () => {
  assert.equal(parseQrScanPayload(' po-tnd-001 '), 'PO-TND-001');
  assert.equal(
    parseQrScanPayload(
      JSON.stringify({ store: 'Pratama Outdoor Manado', id: 1, code: 'PO-TND-001', price: 55000 })
    ),
    'PO-TND-001'
  );

  const txs: RentalTransaction[] = [
    {
      id: 'PO-0001',
      customerName: 'A',
      customerWa: '0812',
      identityType: 'KTP',
      identityNumber: '123',
      kasirName: 'Kasir',
      startDate: '2026-11-29',
      endDate: '2026-12-01',
      days: 2,
      lines: [
        {
          itemId: 1,
          name: 'Tenda LWY Compass 4P',
          qrCode: 'PO-TND-001',
          unitPrice: 55000,
          unit: 'malam',
          isFlat: false,
          qty: 1,
          lineTotal: 110000,
        },
      ],
      subtotal: 110000,
      discount: 11000,
      total: 99000,
      paymentMethod: 'Lunas',
      amountPaid: 99000,
      remainingBalance: 0,
      status: 'Booking',
      qrVerified: false,
      createdAt: '2026-11-29T00:00:00Z',
    },
  ];

  const found = findActiveRentalsByQr(txs, JSON.stringify({ code: 'PO-TND-001' }));
  assert.equal(found.length, 1);
  assert.equal(found[0].id, 'PO-0001');
});

test('buildWhatsAppReceiptMessage hides raw identity numbers for renter privacy', () => {
  const msg = buildWhatsAppReceiptMessage({
    id: 'PO-0001',
    customerName: 'Kevin Mamahit',
    customerWa: '08211111',
    identityType: 'KTP',
    identityNumber: '71710019999',
    kasirName: 'Kasir',
    startDate: '2026-11-28',
    endDate: '2026-11-30',
    days: 2,
    lines: [],
    subtotal: 100000,
    discount: 0,
    total: 100000,
    paymentMethod: 'DP 50%',
    amountPaid: 50000,
    remainingBalance: 50000,
    status: 'Sedang Disewa',
    qrVerified: true,
    createdAt: '2026-11-28T00:00:00Z',
  });
  assert.equal(msg.includes('71710019999'), false);
  assert.equal(msg.includes('Jaminan KTP Terverifikasi'), true);
});

test('calculateAvailableStockForRange returns 0 for archived items (isActive: false)', () => {
  const archivedTent = { ...SEED_GEAR_ITEMS[0], isActive: false };
  assert.equal(
    calculateAvailableStockForRange(archivedTent, '2026-12-10', '2026-12-12', [], {}),
    0
  );
});

