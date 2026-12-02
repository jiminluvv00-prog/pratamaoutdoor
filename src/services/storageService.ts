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

const GEAR_IMAGE_BUCKET = 'gear-images';

export interface StorageActionResult<T = void> {
  ok: boolean;
  data?: T;
  error?: string;
}

export interface StorageLoadResult {
  ok: boolean;
  items: GearItem[];
  transactions: RentalTransaction[];
  error?: string;
}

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

function formatSupabaseError(
  err: { message?: string; code?: string } | null | undefined,
  fallback: string
): string {
  if (!err) return fallback;
  const code = err.code || '';
  const msg = err.message || '';
  const lower = msg.toLowerCase();

  if (code === '23505' || lower.includes('duplicate key')) {
    return 'Kode atau ID data sudah terdaftar di database (duplikat).';
  }
  if (code === '42501' || lower.includes('row-level security') || lower.includes('permission denied')) {
    return 'Akses ditolak oleh database. Pastikan login Mode Asli berhasil dan kebijakan RLS di schema.sql sudah dijalankan.';
  }
  if (code === '23503' || lower.includes('foreign key')) {
    return 'Data masih terhubung dengan riwayat transaksi di database.';
  }
  if (lower.includes('jwt') || lower.includes('not authenticated')) {
    return 'Sesi autentikasi Supabase berakhir. Silakan login ulang di Mode Asli.';
  }
  return msg ? `${fallback} (${msg})` : fallback;
}

function dataUrlToBlob(dataUrl: string): { blob: Blob; ext: string } | null {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(dataUrl.trim());
  if (!match) return null;
  const mime = match[1];
  const base64 = match[2];
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
  return { blob: new Blob([bytes], { type: mime }), ext };
}

async function uploadGearImageIfNeeded(
  imageUrl: string,
  qrCode: string,
  client: NonNullable<typeof supabaseClient>
): Promise<StorageActionResult<string>> {
  const trimmed = imageUrl.trim();
  if (!trimmed.startsWith('data:image/')) {
    return { ok: true, data: trimmed };
  }

  const parsed = dataUrlToBlob(trimmed);
  if (!parsed) {
    return { ok: false, error: 'Format foto unggahan tidak valid untuk diunggah ke server.' };
  }

  const safeSlug = qrCode
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-')
    .replace(/-+/g, '-') || 'gear';
  const filePath = `gear/${safeSlug}-${Date.now()}.${parsed.ext}`;

  try {
    const { error: uploadErr } = await client.storage
      .from(GEAR_IMAGE_BUCKET)
      .upload(filePath, parsed.blob, {
        contentType: parsed.blob.type,
        upsert: true,
      });

    if (uploadErr) {
      return {
        ok: false,
        error: `Gagal upload foto ke Supabase Storage (${uploadErr.message}). Pastikan bucket "${GEAR_IMAGE_BUCKET}" sudah dibuat via schema.sql.`,
      };
    }

    const { data: pubData } = client.storage.from(GEAR_IMAGE_BUCKET).getPublicUrl(filePath);
    if (!pubData?.publicUrl) {
      return { ok: false, error: 'Gagal mendapatkan URL publik foto dari Supabase Storage.' };
    }
    return { ok: true, data: pubData.publicUrl };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Gagal menghubungi Supabase Storage: ${err.message}`
          : 'Gagal mengunggah foto ke Supabase Storage.',
    };
  }
}

export async function loadInitialData(
  clientOverride?: typeof supabaseClient
): Promise<StorageLoadResult> {
  clearLegacyStorageOnce();

  const localItems = readLocal<GearItem[]>(STORAGE_KEYS.items, () => [...SEED_GEAR_ITEMS]);
  const rawLocalTxs = readLocal<RentalTransaction[]>(STORAGE_KEYS.transactions, () => []);
  const localTxs = rawLocalTxs.map(sanitizeTransactionPrivacy);
  if (rawLocalTxs.some((tx) => Boolean(tx.identityNumber))) {
    writeLocal(STORAGE_KEYS.transactions, localTxs);
  }

  const activeClient =
    clientOverride !== undefined
      ? clientOverride
      : isSupabaseConfigured
      ? supabaseClient
      : null;

  if (!activeClient) {
    return {
      ok: true,
      items: localItems,
      transactions: localTxs,
    };
  }

  try {
    const [{ data: dbItems, error: itemsErr }, { data: dbRentals, error: rentalsErr }] =
      await Promise.all([
        activeClient.from('items').select('*, categories(nama_kategori)').order('id_item'),
        activeClient
          .from('rentals')
          .select('*, rental_details(*), returns(*)')
          .order('created_at', { ascending: false }),
      ]);

    if (itemsErr || rentalsErr) {
      return {
        ok: false,
        items: localItems,
        transactions: localTxs,
        error: formatSupabaseError(
          itemsErr || rentalsErr,
          'Gagal memuat data terbaru dari Supabase.'
        ),
      };
    }

    const mappedItems: GearItem[] = (dbItems || []).map((row: Record<string, unknown>) => {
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
        imageUrl: String(row.foto_url || ''),
        isActive: row.is_active !== false,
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
      ok: true,
      items: mappedItems,
      transactions: mappedTxs,
    };
  } catch (err) {
    return {
      ok: false,
      items: localItems,
      transactions: localTxs,
      error:
        err instanceof Error
          ? `Gagal terhubung ke Supabase: ${err.message}`
          : 'Gagal terhubung ke Supabase.',
    };
  }
}

export async function saveGearItem(
  data: Omit<GearItem, 'id'>,
  existingId: number | undefined,
  currentItems: GearItem[],
  clientOverride?: typeof supabaseClient
): Promise<StorageActionResult<{ savedItem: GearItem; items: GearItem[] }>> {
  const activeClient =
    clientOverride !== undefined
      ? clientOverride
      : isSupabaseConfigured
      ? supabaseClient
      : null;

  if (!activeClient) {
    let savedItem: GearItem;
    let nextList: GearItem[];
    if (existingId !== undefined) {
      const existing = currentItems.find((it) => it.id === existingId);
      savedItem = {
        ...data,
        id: existingId,
        isActive: data.isActive ?? existing?.isActive ?? true,
      };
      nextList = currentItems.map((it) => (it.id === existingId ? savedItem : it));
    } else {
      const nextId = currentItems.reduce((m, it) => Math.max(m, it.id), 0) + 1;
      savedItem = { ...data, id: nextId, isActive: data.isActive ?? true };
      nextList = [savedItem, ...currentItems];
    }
    writeLocal(STORAGE_KEYS.items, nextList);
    return { ok: true, data: { savedItem, items: nextList } };
  }

  try {
    const uploadRes = await uploadGearImageIfNeeded(data.imageUrl, data.qrCode, activeClient);
    if (!uploadRes.ok) {
      return { ok: false, error: uploadRes.error };
    }
    const finalImageUrl = uploadRes.data ?? data.imageUrl;

    const { data: cats, error: catErr } = await activeClient
      .from('categories')
      .select('id_kategori, nama_kategori');

    if (catErr) {
      return {
        ok: false,
        error: formatSupabaseError(catErr, 'Gagal membaca kategori alat di Supabase.'),
      };
    }

    const catMap = new Map<string, number>(
      ((cats as { id_kategori: number; nama_kategori: string }[]) || []).map((c) => [
        c.nama_kategori,
        c.id_kategori,
      ])
    );

    const dbPayload = {
      id_kategori: catMap.get(data.category) ?? null,
      nama: data.name,
      harga_sewa_harian: data.price,
      satuan_durasi: data.unit,
      is_flat: Boolean(data.isFlat),
      stok_total: data.stock,
      kode_qr: data.qrCode,
      kondisi: data.condition,
      foto_url: finalImageUrl,
      is_active: data.isActive ?? true,
    };

    let savedId = existingId;
    if (existingId !== undefined) {
      const { error: updateErr } = await activeClient
        .from('items')
        .update(dbPayload)
        .eq('id_item', existingId);
      if (updateErr) {
        return {
          ok: false,
          error: formatSupabaseError(updateErr, 'Gagal memperbarui data alat di Supabase.'),
        };
      }
    } else {
      const { data: inserted, error: insertErr } = await activeClient
        .from('items')
        .insert(dbPayload)
        .select('id_item')
        .single();
      if (insertErr || !inserted) {
        return {
          ok: false,
          error: formatSupabaseError(insertErr, 'Gagal menyimpan alat baru ke Supabase.'),
        };
      }
      savedId = Number((inserted as { id_item: number }).id_item);
    }

    const savedItem: GearItem = {
      ...data,
      id: savedId as number,
      imageUrl: finalImageUrl,
      isActive: dbPayload.is_active,
    };

    const nextList =
      existingId !== undefined
        ? currentItems.map((it) => (it.id === existingId ? savedItem : it))
        : [savedItem, ...currentItems];

    writeLocal(STORAGE_KEYS.items, nextList);
    return { ok: true, data: { savedItem, items: nextList } };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Gagal menyimpan data alat: ${err.message}`
          : 'Gagal menyimpan data alat ke Supabase.',
    };
  }
}

export async function setGearItemActiveStatus(
  id: number,
  isActive: boolean,
  currentItems: GearItem[],
  clientOverride?: typeof supabaseClient
): Promise<StorageActionResult<GearItem[]>> {
  const activeClient =
    clientOverride !== undefined
      ? clientOverride
      : isSupabaseConfigured
      ? supabaseClient
      : null;

  if (activeClient) {
    try {
      const { error } = await activeClient
        .from('items')
        .update({ is_active: isActive })
        .eq('id_item', id);
      if (error) {
        return {
          ok: false,
          error: formatSupabaseError(
            error,
            isActive ? 'Gagal mengaktifkan alat di Supabase.' : 'Gagal mengarsipkan alat di Supabase.'
          ),
        };
      }
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? `Gagal mengubah status alat: ${err.message}`
            : 'Gagal mengubah status alat di Supabase.',
      };
    }
  }

  const updatedList = currentItems.map((it) => (it.id === id ? { ...it, isActive } : it));
  writeLocal(STORAGE_KEYS.items, updatedList);
  return { ok: true, data: updatedList };
}

export async function saveTransactionCreated(
  tx: RentalTransaction,
  allTxs: RentalTransaction[],
  clientOverride?: typeof supabaseClient
): Promise<StorageActionResult<void>> {
  const sanitizedAll = allTxs.map(sanitizeTransactionPrivacy);
  const activeClient =
    clientOverride !== undefined
      ? clientOverride
      : isSupabaseConfigured
      ? supabaseClient
      : null;

  if (!activeClient) {
    writeLocal(STORAGE_KEYS.transactions, sanitizedAll);
    return { ok: true };
  }

  try {
    const { error: rentalErr } = await activeClient.from('rentals').insert({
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

    if (rentalErr) {
      return {
        ok: false,
        error: formatSupabaseError(rentalErr, 'Gagal menyimpan transaksi sewa ke Supabase.'),
      };
    }

    if (tx.lines.length > 0) {
      const { error: detailsErr } = await activeClient.from('rental_details').insert(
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

      if (detailsErr) {
        return {
          ok: false,
          error: formatSupabaseError(
            detailsErr,
            'Gagal menyimpan rincian barang transaksi ke Supabase.'
          ),
        };
      }
    }

    writeLocal(STORAGE_KEYS.transactions, sanitizedAll);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Gagal menyimpan transaksi: ${err.message}`
          : 'Gagal menyimpan transaksi ke Supabase.',
    };
  }
}

export async function saveTransactionPickup(
  updatedTx: RentalTransaction,
  allTxs: RentalTransaction[],
  clientOverride?: typeof supabaseClient
): Promise<StorageActionResult<void>> {
  const activeClient =
    clientOverride !== undefined
      ? clientOverride
      : isSupabaseConfigured
      ? supabaseClient
      : null;

  if (activeClient) {
    try {
      const { error } = await activeClient
        .from('rentals')
        .update({ status: updatedTx.status })
        .eq('id_rental', updatedTx.id);
      if (error) {
        return {
          ok: false,
          error: formatSupabaseError(error, 'Gagal memperbarui status serah terima di Supabase.'),
        };
      }
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? `Gagal memperbarui status serah terima: ${err.message}`
            : 'Gagal memperbarui status serah terima di Supabase.',
      };
    }
  }

  writeLocal(STORAGE_KEYS.transactions, allTxs.map(sanitizeTransactionPrivacy));
  return { ok: true };
}

export async function saveTransactionReturn(
  updatedTx: RentalTransaction,
  allTxs: RentalTransaction[],
  clientOverride?: typeof supabaseClient
): Promise<StorageActionResult<void>> {
  if (!updatedTx.returnRecord) {
    return { ok: false, error: 'Data pengembalian tidak lengkap.' };
  }

  const activeClient =
    clientOverride !== undefined
      ? clientOverride
      : isSupabaseConfigured
      ? supabaseClient
      : null;

  if (activeClient) {
    try {
      const { error: rentalErr } = await activeClient
        .from('rentals')
        .update({
          status: updatedTx.status,
          sisa_tagihan: 0,
        })
        .eq('id_rental', updatedTx.id);

      if (rentalErr) {
        return {
          ok: false,
          error: formatSupabaseError(rentalErr, 'Gagal memperbarui status pengembalian di Supabase.'),
        };
      }

      const { error: returnErr } = await activeClient.from('returns').insert({
        id_rental: updatedTx.id,
        tgl_kembali_aktual: updatedTx.returnRecord.actualReturnDate,
        kondisi_akhir: updatedTx.returnRecord.condition,
        hari_telat: updatedTx.returnRecord.lateDays,
        denda_keterlambatan: updatedTx.returnRecord.lateFine,
        biaya_kerusakan: updatedTx.returnRecord.damageCost,
        total_pelunasan: updatedTx.returnRecord.totalSettlementPaid,
        catatan: updatedTx.returnRecord.notes,
      });

      if (returnErr) {
        return {
          ok: false,
          error: formatSupabaseError(returnErr, 'Gagal mencatat riwayat pengembalian di Supabase.'),
        };
      }
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? `Gagal menyimpan pengembalian: ${err.message}`
            : 'Gagal menyimpan pengembalian ke Supabase.',
      };
    }
  }

  writeLocal(STORAGE_KEYS.transactions, allTxs.map(sanitizeTransactionPrivacy));
  return { ok: true };
}
