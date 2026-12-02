-- ============================================================================
-- SewaGriya ERP – Pratama Outdoor Manado (@sewaalatoudoormanado)
-- Skema Database PostgreSQL (Supabase Free Tier)
-- Mengacu pada ERD Proposal (Bab 4.4)
-- ============================================================================

-- 1. USERS (Pengguna Internal: Kasir & Pemilik Toko)
CREATE TABLE IF NOT EXISTS users (
  id_user UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('kasir', 'pemilik')),
  full_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. CATEGORIES (Kategori Alat Camping)
CREATE TABLE IF NOT EXISTS categories (
  id_kategori SERIAL PRIMARY KEY,
  nama_kategori TEXT UNIQUE NOT NULL
);

-- 3. ITEMS (Master Katalog Alat & Stok)
CREATE TABLE IF NOT EXISTS items (
  id_item SERIAL PRIMARY KEY,
  id_kategori INTEGER REFERENCES categories(id_kategori) ON DELETE SET NULL,
  nama TEXT NOT NULL,
  merek TEXT DEFAULT 'Pratama Gear',
  kapasitas TEXT DEFAULT '-',
  harga_sewa_harian INTEGER NOT NULL CHECK (harga_sewa_harian >= 0),
  satuan_durasi TEXT NOT NULL CHECK (satuan_durasi IN ('malam', 'hari', 'pcs')),
  is_flat BOOLEAN NOT NULL DEFAULT FALSE,
  stok_total INTEGER NOT NULL DEFAULT 1 CHECK (stok_total >= 0),
  kode_qr TEXT UNIQUE NOT NULL,
  kondisi TEXT NOT NULL DEFAULT 'Baik' CHECK (kondisi IN ('Baik', 'Perawatan', 'Rusak')),
  foto_url TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE items ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

-- 4. CUSTOMERS (Data Penyewa & Jaminan Identitas)
CREATE TABLE IF NOT EXISTS customers (
  id_customer UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nama TEXT NOT NULL,
  no_hp TEXT NOT NULL,
  jenis_identitas TEXT NOT NULL CHECK (jenis_identitas IN ('KTP', 'SIM', 'KTM')),
  no_identitas TEXT NOT NULL,
  blacklisted BOOLEAN NOT NULL DEFAULT FALSE,
  catatan TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. RENTALS (Transaksi Sewa Utama)
CREATE TABLE IF NOT EXISTS rentals (
  id_rental TEXT PRIMARY KEY, -- Format: PO-0001
  id_customer UUID REFERENCES customers(id_customer) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  customer_wa TEXT NOT NULL,
  identity_type TEXT NOT NULL,
  identity_number TEXT NOT NULL,
  kasir_username TEXT NOT NULL,
  tgl_sewa DATE NOT NULL,
  tgl_kembali_rencana DATE NOT NULL,
  durasi_hari INTEGER NOT NULL CHECK (durasi_hari >= 1),
  subtotal INTEGER NOT NULL,
  diskon INTEGER NOT NULL DEFAULT 0,
  total_biaya INTEGER NOT NULL,
  metode_bayar TEXT NOT NULL CHECK (metode_bayar IN ('Lunas', 'DP 50%')),
  jumlah_dibayar INTEGER NOT NULL,
  sisa_tagihan INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('Booking', 'Sedang Disewa', 'Selesai', 'Terlambat', 'Dibatalkan')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. RENTAL_DETAILS (Rincian Item per Transaksi Sewa)
CREATE TABLE IF NOT EXISTS rental_details (
  id_detail UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_rental TEXT NOT NULL REFERENCES rentals(id_rental) ON DELETE CASCADE,
  id_item INTEGER NOT NULL REFERENCES items(id_item),
  nama_item TEXT NOT NULL,
  kode_qr TEXT NOT NULL,
  harga_satuan INTEGER NOT NULL,
  satuan_durasi TEXT NOT NULL,
  is_flat BOOLEAN NOT NULL DEFAULT FALSE,
  jumlah INTEGER NOT NULL CHECK (jumlah >= 1),
  subtotal INTEGER NOT NULL
);

-- 7. PAYMENTS (Pembayaran Awal, DP 50%, & Pelunasan)
CREATE TABLE IF NOT EXISTS payments (
  id_payment UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_rental TEXT NOT NULL REFERENCES rentals(id_rental) ON DELETE CASCADE,
  jenis TEXT NOT NULL CHECK (jenis IN ('Lunas', 'DP 50%', 'Pelunasan & Denda')),
  jumlah INTEGER NOT NULL,
  tgl_bayar TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. RETURNS (Pengembalian, Kondisi Akhir, & Denda)
CREATE TABLE IF NOT EXISTS returns (
  id_return UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_rental TEXT NOT NULL REFERENCES rentals(id_rental) ON DELETE CASCADE,
  tgl_kembali_aktual DATE NOT NULL,
  kondisi_akhir TEXT NOT NULL CHECK (kondisi_akhir IN ('Baik', 'Terlambat', 'Rusak/Hilang')),
  hari_telat INTEGER NOT NULL DEFAULT 0,
  denda_keterlambatan INTEGER NOT NULL DEFAULT 0,
  biaya_kerusakan INTEGER NOT NULL DEFAULT 0,
  total_pelunasan INTEGER NOT NULL DEFAULT 0,
  catatan TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index untuk percepatan cek anti-double booking berdasarkan rentang tanggal
CREATE INDEX IF NOT EXISTS idx_rentals_dates_status ON rentals (tgl_sewa, tgl_kembali_rencana, status);
CREATE INDEX IF NOT EXISTS idx_rental_details_item ON rental_details (id_item);

-- Seed Kategori & 15 Alat Asli Pratama Outdoor Manado
INSERT INTO categories (nama_kategori) VALUES
  ('Tenda'),
  ('Tas & Carrier'),
  ('Alat Masak'),
  ('Penerangan'),
  ('Perlengkapan Tidur & Santai')
ON CONFLICT (nama_kategori) DO NOTHING;

INSERT INTO items (id_item, id_kategori, nama, harga_sewa_harian, satuan_durasi, is_flat, stok_total, kode_qr, foto_url, is_active) VALUES
  (1,  (SELECT id_kategori FROM categories WHERE nama_kategori = 'Tenda'), 'Tenda LWY Compass 4P', 55000, 'malam', FALSE, 5, 'PO-TND-001', '/images/gear/item-1.jpg', TRUE),
  (2,  (SELECT id_kategori FROM categories WHERE nama_kategori = 'Tenda'), 'Tenda Ultra Light LWY Compass 2P', 45000, 'malam', FALSE, 4, 'PO-TND-002', '/images/gear/item-2.jpg', TRUE),
  (3,  (SELECT id_kategori FROM categories WHERE nama_kategori = 'Tas & Carrier'), 'Tas Carrier Consina 65L', 35000, 'hari', FALSE, 6, 'PO-TAS-003', '/images/gear/item-3.jpg', TRUE),
  (4,  (SELECT id_kategori FROM categories WHERE nama_kategori = 'Alat Masak'), 'Kompor Bunga', 15000, 'hari', FALSE, 6, 'PO-MSK-004', '/images/gear/item-4.jpg', TRUE),
  (5,  (SELECT id_kategori FROM categories WHERE nama_kategori = 'Alat Masak'), 'Nesting', 15000, 'hari', FALSE, 6, 'PO-MSK-005', '/images/gear/item-5.jpg', TRUE),
  (6,  (SELECT id_kategori FROM categories WHERE nama_kategori = 'Alat Masak'), 'Gas Isi Ulang / Tukar', 10000, 'pcs', TRUE, 12, 'PO-MSK-006', '/images/gear/item-6.jpg', TRUE),
  (7,  (SELECT id_kategori FROM categories WHERE nama_kategori = 'Tenda'), 'Flysheet 3x4', 15000, 'hari', FALSE, 5, 'PO-TND-007', '/images/gear/item-7.jpg', TRUE),
  (8,  (SELECT id_kategori FROM categories WHERE nama_kategori = 'Perlengkapan Tidur & Santai'), 'Matras', 8000, 'hari', FALSE, 15, 'PO-TDR-008', '/images/gear/item-8.jpg', TRUE),
  (9,  (SELECT id_kategori FROM categories WHERE nama_kategori = 'Perlengkapan Tidur & Santai'), 'Hammock', 10000, 'hari', FALSE, 6, 'PO-TDR-009', '/images/gear/item-9.jpg', TRUE),
  (10, (SELECT id_kategori FROM categories WHERE nama_kategori = 'Perlengkapan Tidur & Santai'), 'Meja Lipat', 15000, 'hari', FALSE, 4, 'PO-TDR-010', '/images/gear/item-10.jpg', TRUE),
  (11, (SELECT id_kategori FROM categories WHERE nama_kategori = 'Perlengkapan Tidur & Santai'), 'Kursi Lipat', 15000, 'hari', FALSE, 8, 'PO-TDR-011', '/images/gear/item-11.jpg', TRUE),
  (12, (SELECT id_kategori FROM categories WHERE nama_kategori = 'Tas & Carrier'), 'Tracking Pole', 15000, 'hari', FALSE, 8, 'PO-TAS-012', '/images/gear/item-12.jpg', TRUE),
  (13, (SELECT id_kategori FROM categories WHERE nama_kategori = 'Penerangan'), 'Lampu Tenda Kotak Mini', 5000, 'hari', FALSE, 8, 'PO-PNR-013', '/images/gear/item-13.jpg', TRUE),
  (14, (SELECT id_kategori FROM categories WHERE nama_kategori = 'Penerangan'), 'Lampu Tenda Bulat Mini', 10000, 'hari', FALSE, 6, 'PO-PNR-014', '/images/gear/item-14.jpg', TRUE),
  (15, (SELECT id_kategori FROM categories WHERE nama_kategori = 'Penerangan'), 'Head Lamp', 8000, 'hari', FALSE, 8, 'PO-PNR-015', '/images/gear/item-15.jpg', TRUE)
ON CONFLICT (id_item) DO NOTHING;

-- Sinkronkan sequence id_item agar penambahan barang baru tidak bentrok ID
SELECT setval(
  pg_get_serial_sequence('items', 'id_item'),
  COALESCE((SELECT MAX(id_item) FROM items), 1),
  TRUE
);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS): Batasi akses data toko hanya untuk staf terautentikasi
-- ============================================================================
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE items ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE rentals ENABLE ROW LEVEL SECURITY;
ALTER TABLE rental_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE returns ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "staff_select_users" ON users;
DROP POLICY IF EXISTS "staff_insert_users" ON users;
DROP POLICY IF EXISTS "staff_update_users" ON users;
CREATE POLICY "staff_select_users" ON users FOR SELECT TO authenticated USING (true);
CREATE POLICY "staff_insert_users" ON users FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "staff_update_users" ON users FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_read_categories" ON categories;
CREATE POLICY "staff_read_categories" ON categories FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "staff_read_items" ON items;
DROP POLICY IF EXISTS "staff_insert_items" ON items;
DROP POLICY IF EXISTS "staff_update_items" ON items;
CREATE POLICY "staff_read_items" ON items FOR SELECT TO authenticated USING (true);
CREATE POLICY "staff_insert_items" ON items FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "staff_update_items" ON items FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_rw_customers" ON customers;
CREATE POLICY "staff_rw_customers" ON customers FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_select_rentals" ON rentals;
DROP POLICY IF EXISTS "staff_insert_rentals" ON rentals;
DROP POLICY IF EXISTS "staff_update_rentals" ON rentals;
CREATE POLICY "staff_select_rentals" ON rentals FOR SELECT TO authenticated USING (true);
CREATE POLICY "staff_insert_rentals" ON rentals FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "staff_update_rentals" ON rentals FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_select_rental_details" ON rental_details;
DROP POLICY IF EXISTS "staff_insert_rental_details" ON rental_details;
CREATE POLICY "staff_select_rental_details" ON rental_details FOR SELECT TO authenticated USING (true);
CREATE POLICY "staff_insert_rental_details" ON rental_details FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "staff_select_payments" ON payments;
DROP POLICY IF EXISTS "staff_insert_payments" ON payments;
CREATE POLICY "staff_select_payments" ON payments FOR SELECT TO authenticated USING (true);
CREATE POLICY "staff_insert_payments" ON payments FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "staff_select_returns" ON returns;
DROP POLICY IF EXISTS "staff_insert_returns" ON returns;
CREATE POLICY "staff_select_returns" ON returns FOR SELECT TO authenticated USING (true);
CREATE POLICY "staff_insert_returns" ON returns FOR INSERT TO authenticated WITH CHECK (true);

-- ============================================================================
-- SUPABASE STORAGE BUCKET (gear-images) untuk upload foto alat Mode Asli
-- ============================================================================
DO $$
BEGIN
  INSERT INTO storage.buckets (id, name, public)
  VALUES ('gear-images', 'gear-images', TRUE)
  ON CONFLICT (id) DO UPDATE SET public = TRUE;

  DROP POLICY IF EXISTS "public_read_gear_images" ON storage.objects;
  DROP POLICY IF EXISTS "auth_upload_gear_images" ON storage.objects;
  DROP POLICY IF EXISTS "auth_update_gear_images" ON storage.objects;

  CREATE POLICY "public_read_gear_images"
    ON storage.objects FOR SELECT
    USING (bucket_id = 'gear-images');

  CREATE POLICY "auth_upload_gear_images"
    ON storage.objects FOR INSERT
    TO authenticated
    WITH CHECK (bucket_id = 'gear-images');

  CREATE POLICY "auth_update_gear_images"
    ON storage.objects FOR UPDATE
    TO authenticated
    USING (bucket_id = 'gear-images')
    WITH CHECK (bucket_id = 'gear-images');
EXCEPTION
  WHEN undefined_table THEN
    NULL;
END $$;
