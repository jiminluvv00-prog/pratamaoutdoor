import test from 'node:test';
import assert from 'node:assert/strict';

function installMemoryLocalStorage() {
  const store = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: mockStorage,
    configurable: true,
    writable: true,
  });
  return mockStorage;
}

installMemoryLocalStorage();

import type { SupabaseClient } from '@supabase/supabase-js';
import {
  saveGearItem,
  saveTransactionCreated,
  setGearItemActiveStatus,
} from './storageService';
import { GearItem, RentalTransaction } from '../types/erp';

const SAMPLE_TX: RentalTransaction = {
  id: 'PO-0001',
  customerName: 'Budi',
  customerWa: '08123456789',
  identityType: 'KTP',
  identityNumber: '',
  kasirName: 'Kasir',
  startDate: '2026-12-01',
  endDate: '2026-12-03',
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
  status: 'Sedang Disewa',
  qrVerified: true,
  createdAt: '2026-12-01T10:00:00Z',
};

test('saveTransactionCreated returns error and does not write local cache when Supabase fails', async () => {
  localStorage.clear();
  const failingClient = {
    from() {
      return {
        insert: async () => ({
          error: { code: '42501', message: 'new row violates row-level security policy' },
        }),
      };
    },
  } as unknown as SupabaseClient;

  const res = await saveTransactionCreated(SAMPLE_TX, [SAMPLE_TX], failingClient);
  assert.equal(res.ok, false);
  assert.match(res.error || '', /RLS|ditolak/i);
  assert.equal(localStorage.getItem('sewagriya_transactions_v2'), null);
});

test('saveGearItem uploads data-URI photos to Supabase Storage and returns assigned DB id', async () => {
  localStorage.clear();
  let uploadedBucket = '';
  let insertedFotoUrl = '';

  const okClient = {
    storage: {
      from(bucket: string) {
        uploadedBucket = bucket;
        return {
          upload: async () => ({ error: null }),
          getPublicUrl: (path: string) => ({
            data: { publicUrl: `https://demo.supabase.co/storage/v1/object/public/${bucket}/${path}` },
          }),
        };
      },
    },
    from(table: string) {
      if (table === 'categories') {
        return {
          select: async () => ({
            data: [{ id_kategori: 1, nama_kategori: 'Tenda' }],
            error: null,
          }),
        };
      }
      if (table === 'items') {
        return {
          insert: (payload: { foto_url: string }) => {
            insertedFotoUrl = payload.foto_url;
            return {
              select: () => ({
                single: async () => ({ data: { id_item: 16 }, error: null }),
              }),
            };
          },
        };
      }
      throw new Error(`Unexpected table ${table}`);
    },
  } as unknown as SupabaseClient;

  const tinyPngDataUrl =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

  const res = await saveGearItem(
    {
      name: 'Jaket Gunung Waterproof',
      category: 'Tenda',
      price: 25000,
      unit: 'hari',
      isFlat: false,
      stock: 4,
      qrCode: 'PO-JKT-016',
      condition: 'Baik',
      imageUrl: tinyPngDataUrl,
    },
    undefined,
    [],
    okClient
  );

  assert.equal(res.ok, true);
  assert.equal(uploadedBucket, 'gear-images');
  assert.match(insertedFotoUrl, /^https:\/\/demo\.supabase\.co\/storage/);
  assert.equal(res.data?.savedItem.id, 16);
});

test('setGearItemActiveStatus archives item cleanly and reports Supabase errors without corrupting state', async () => {
  localStorage.clear();
  const initial: GearItem[] = [
    {
      id: 1,
      name: 'Tenda LWY Compass 4P',
      category: 'Tenda',
      price: 55000,
      unit: 'malam',
      stock: 5,
      qrCode: 'PO-TND-001',
      condition: 'Baik',
      imageUrl: '/images/gear/item-1.jpg',
      isActive: true,
    },
  ];

  const failingClient = {
    from() {
      return {
        update: () => ({
          eq: async () => ({ error: { message: 'network timeout' } }),
        }),
      };
    },
  } as unknown as SupabaseClient;

  const failRes = await setGearItemActiveStatus(1, false, initial, failingClient);
  assert.equal(failRes.ok, false);
  assert.equal(localStorage.getItem('sewagriya_items_v2'), null);

  const okClient = {
    from() {
      return {
        update: () => ({
          eq: async () => ({ error: null }),
        }),
      };
    },
  } as unknown as SupabaseClient;

  const okRes = await setGearItemActiveStatus(1, false, initial, okClient);
  assert.equal(okRes.ok, true);
  assert.equal(okRes.data?.[0].isActive, false);
});
