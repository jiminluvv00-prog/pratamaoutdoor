import { SEED_GEAR_ITEMS } from '../data/seedData';
import { isSupabaseConfigured, supabaseClient } from '../lib/supabase';
import { GearItem, RentalTransaction } from '../types/erp';

const STORAGE_KEYS = {
  items: 'sewagriya_items_v2',
  transactions: 'sewagriya_transactions_v2',
};

const LEGACY_KEYS = [
  'sewagriya_items_v1',
  'sewagriya_transactions_v1',
  'sewagriya_uat_feedback_v1',
  'sewagriya_uat_checked_v1',
  'sewagriya_customers_v1',
  'sewagriya_maintenance_v1',
];

function clearLegacyStorageOnce(): void {
  try {
    for (const key of LEGACY_KEYS) {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage access errors
  }
}

function sanitizeTransactionPrivacy(tx: RentalTransaction): RentalTransaction {
  if (!tx.identityNumber) return tx;
  return {
    ...tx,
    identityNumber: '',
  };
}

function readLocal<T>(key: string, fallback: () => T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      const initial = fallback();
      localStorage.setItem(key, JSON.stringify(initial));
      return initial;
    }
    return JSON.parse(raw) as T;
  } catch {
    return fallback();
  }
}

function writeLocal<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export interface StorageLoadResult {
  items: GearItem[];
  transactions: RentalTransaction[];
}

export async function loadInitialData(): Promise<StorageLoadResult> {
  clearLegacyStorageOnce();

  const localItems = readLocal<GearItem[]>(STORAGE_KEYS.items, () => [...SEED_GEAR_ITEMS]);
  const rawLocalTxs = readLocal<RentalTransaction[]>(STORAGE_KEYS.transactions, () => []);
  const localTxs = rawLocalTxs.map(sanitizeTransactionPrivacy);
  if (rawLocalTxs.some((tx) => Boolean(tx.identityNumber))) {
    writeLocal(STORAGE_KEYS.transactions, localTxs);
  }

  if (!isSupabaseConfigured || !supabaseClient) {
    return {
      items: localItems,
      transactions: localTxs,
    };
  }

  try {
    const [{ data: dbItems, error: itemsErr }, { data: dbRentals, error: rentalsErr }] =
      await Promise.all([
        supabaseClient.from('items').select('*, categories(nama_kategori)').order('id_item'),
        supabaseClient
          .from('rentals')
          .select('*, rental_details(*), returns(*)')
          .order('created_at', { ascending: false }),
      ]);

    if (itemsErr || rentalsErr || !dbItems || dbItems.length === 0) {
      return {
        items: localItems,
        transactions: localTxs,
      };
    }

    const mappedItems: GearItem[] = dbItems.map((row: Record<string, unknown>) => {
      const catObj = row.categories as { nama_kategori?: string } | null;
      return {
        id: Number(row.id_item),
        name: String(row.nama),
        category: (catObj?.nama_kategori || 'Tenda') as GearItem['category'],
        price: Number(row.harga_sewa_harian),
        unit: (row.satuan_durasi || 'hari') as GearItem['unit'],
        isFlat: Boolean(row.is_flat),
        stock: Number(row.stok_total),
        qrCode: String(row.kode_qr),
        condition: (row.kondisi || 'Baik') as GearItem['condition'],
        imageUrl: String(row.foto_url || '/images/gear/item-1.jpg'),
      };
    });

    const mappedTxs: RentalTransaction[] = (dbRentals || []).map(
      (r: Record<string, unknown>) => {
        const details = (r.rental_details as Record<string, unknown>[]) || [];
        const returnsArr = (r.returns as Record<string, unknown>[]) || [];
        const ret = returnsArr[0];
        return {
          id: String(r.id_rental),
          customerName: String(r.customer_name),
          customerWa: String(r.customer_wa),
          identityType: String(r.identity_type) as RentalTransaction['identityType'],
          identityNumber: '',
          kasirName: String(r.kasir_username),
          startDate: String(r.tgl_sewa),
          endDate: String(r.tgl_kembali_rencana),
          days: Number(r.durasi_hari),
          lines: details.map((d) => ({
            itemId: Number(d.id_item),
            name: String(d.nama_item),
            qrCode: String(d.kode_qr),
            unitPrice: Number(d.harga_satuan),
            unit: String(d.satuan_durasi) as GearItem['unit'],
            isFlat: Boolean(d.is_flat),
            qty: Number(d.jumlah),
            lineTotal: Number(d.subtotal),
          })),
          subtotal: Number(r.subtotal),
          discount: Number(r.diskon),
          total: Number(r.total_biaya),
          paymentMethod: String(r.metode_bayar) as RentalTransaction['paymentMethod'],
          amountPaid: Number(r.jumlah_dibayar),
          remainingBalance: Number(r.sisa_tagihan),
          status: String(r.status) as RentalTransaction['status'],
          qrVerified: String(r.status) !== 'Booking',
          createdAt: String(r.created_at),
          returnRecord: ret
            ? {
                actualReturnDate: String(ret.tgl_kembali_aktual),
                condition: String(ret.kondisi_akhir) as 'Baik' | 'Terlambat' | 'Rusak/Hilang',
                lateDays: Number(ret.hari_telat),
                lateFine: Number(ret.denda_keterlambatan),
                damageCost: Number(ret.biaya_kerusakan),
                totalSettlementPaid: Number(ret.total_pelunasan),
                notes: String(ret.catatan || ''),
                processedAt: String(ret.created_at),
              }
            : undefined,
        };
      }
    );

    writeLocal(STORAGE_KEYS.items, mappedItems);
    writeLocal(STORAGE_KEYS.transactions, mappedTxs);

    return {
      items: mappedItems,
      transactions: mappedTxs,
    };
  } catch {
    return {
      items: localItems,
      transactions: localTxs,
    };
  }
}

export async function saveItemsList(items: GearItem[]): Promise<void> {
  writeLocal(STORAGE_KEYS.items, items);
  if (!isSupabaseConfigured || !supabaseClient) return;
  try {
    const { data: cats } = await supabaseClient.from('categories').select('id_kategori, nama_kategori');
    const catMap = new Map<string, number>(
      ((cats as { id_kategori: number; nama_kategori: string }[]) || []).map((c) => [
        c.nama_kategori,
        c.id_kategori,
      ])
    );

    for (const item of items) {
      await supabaseClient.from('items').upsert({
        id_item: item.id,
        id_kategori: catMap.get(item.category) ?? null,
        nama: item.name,
        harga_sewa_harian: item.price,
        satuan_durasi: item.unit,
        is_flat: Boolean(item.isFlat),
        stok_total: item.stock,
        kode_qr: item.qrCode,
        kondisi: item.condition,
        foto_url: item.imageUrl,
      });
    }
  } catch {
    // Local storage already persisted
  }
}

export async function deleteItemById(id: number, updatedList: GearItem[]): Promise<void> {
  writeLocal(STORAGE_KEYS.items, updatedList);
  if (!isSupabaseConfigured || !supabaseClient) return;
  try {
    await supabaseClient.from('items').delete().eq('id_item', id);
  } catch {
    // Local storage already persisted
  }
}

export async function saveTransactionCreated(
  tx: RentalTransaction,
  allTxs: RentalTransaction[]
): Promise<void> {
  const sanitizedAll = allTxs.map(sanitizeTransactionPrivacy);
  writeLocal(STORAGE_KEYS.transactions, sanitizedAll);
  if (!isSupabaseConfigured || !supabaseClient) return;
  try {
    await supabaseClient.from('rentals').insert({
      id_rental: tx.id,
      customer_name: tx.customerName,
      customer_wa: tx.customerWa,
      identity_type: tx.identityType,
      identity_number: 'TERVERIFIKASI',
      kasir_username: tx.kasirName,
      tgl_sewa: tx.startDate,
      tgl_kembali_rencana: tx.endDate,
      durasi_hari: tx.days,
      subtotal: tx.subtotal,
      diskon: tx.discount,
      total_biaya: tx.total,
      metode_bayar: tx.paymentMethod,
      jumlah_dibayar: tx.amountPaid,
      sisa_tagihan: tx.remainingBalance,
      status: tx.status,
    });
    if (tx.lines.length > 0) {
      await supabaseClient.from('rental_details').insert(
        tx.lines.map((l) => ({
          id_rental: tx.id,
          id_item: l.itemId,
          nama_item: l.name,
          kode_qr: l.qrCode,
          harga_satuan: l.unitPrice,
          satuan_durasi: l.unit,
          is_flat: l.isFlat,
          jumlah: l.qty,
          subtotal: l.lineTotal,
        }))
      );
    }
  } catch {
    // Local storage already persisted
  }
}

export async function saveTransactionPickup(
  updatedTx: RentalTransaction,
  allTxs: RentalTransaction[]
): Promise<void> {
  writeLocal(STORAGE_KEYS.transactions, allTxs.map(sanitizeTransactionPrivacy));
  if (!isSupabaseConfigured || !supabaseClient) return;
  try {
    await supabaseClient
      .from('rentals')
      .update({
        status: updatedTx.status,
      })
      .eq('id_rental', updatedTx.id);
  } catch {
    // Local storage already persisted
  }
}

export async function saveTransactionReturn(
  updatedTx: RentalTransaction,
  allTxs: RentalTransaction[]
): Promise<void> {
  writeLocal(STORAGE_KEYS.transactions, allTxs.map(sanitizeTransactionPrivacy));
  if (!isSupabaseConfigured || !supabaseClient || !updatedTx.returnRecord) return;
  try {
    await supabaseClient
      .from('rentals')
      .update({
        status: updatedTx.status,
        sisa_tagihan: 0,
      })
      .eq('id_rental', updatedTx.id);

    await supabaseClient.from('returns').insert({
      id_rental: updatedTx.id,
      tgl_kembali_aktual: updatedTx.returnRecord.actualReturnDate,
      kondisi_akhir: updatedTx.returnRecord.condition,
      hari_telat: updatedTx.returnRecord.lateDays,
      denda_keterlambatan: updatedTx.returnRecord.lateFine,
      biaya_kerusakan: updatedTx.returnRecord.damageCost,
      total_pelunasan: updatedTx.returnRecord.totalSettlementPaid,
      catatan: updatedTx.returnRecord.notes,
    });
  } catch {
    // Local storage already persisted
  }
}
