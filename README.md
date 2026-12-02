# SewaGriya ERP – Pratama Outdoor Manado

Sistem ERP & Kasir POS penyewaan alat camping berbasis web untuk **Pratama Outdoor Manado** (`@sewaalatoudoormanado`, WhatsApp: `082188962084`).

## Fitur Utama
- **Login Staf & Mode Demo Terpisah (`Kasir` & `Pemilik`)**: Autentikasi staf internal menggunakan **Supabase Auth (Email & OTP)** pada Mode Asli, serta **Mode Demo** 1-klik yang berjalan terpisah di memori sementara tanpa menyentuh data asli toko.
- **Anti-Double Booking**: Ketersediaan stok dihitung otomatis berdasarkan irisan rentang tanggal pinjam & kembali.
- **Kasir POS & Diskon Otomatis**: Input identitas jaminan (KTP/SIM/KTM) dengan penghapusan nomor identitas otomatis demi privasi, verifikasi QR unit, diskon otomatis **10%** untuk total sewa > **Rp 100.000**, opsi **DP 50%** atau **Lunas**, serta Nota Digital + kirim WhatsApp.
- **Katalog, Foto Produk & Pengembalian QR**: Tambah/edit/arsipkan alat beserta upload foto ke Supabase Storage atau galeri toko, cetak stiker QR unit, dan proses pengembalian dengan hitung denda harian otomatis serta pemulihan stok.
- **Rekomendasi Paket Cerdas**: Mesin rekomendasi berbasis aturan (*Rule-Based Decision Engine*) yang langsung mengisi keranjang POS dalam 1 klik.
- **Dashboard Pemilik & Riwayat**: KPI pendapatan, grafik tren alat terlaris, riwayat transaksi, dan ekspor CSV/cetak laporan.

## Menjalankan di Lokal & Deploy ke Vercel (5 Langkah)
1. **Instal dependensi**: `npm install`
2. **Jalankan mode pengembangan lokal**: `npm run dev` (gunakan **Mode Demo** untuk simulasi tanpa backend, atau sambungkan Supabase untuk Mode Asli).
3. **Hubungkan Supabase (Wajib untuk Mode Asli & Email OTP)**:
   - Buat proyek gratis di [Supabase](https://supabase.com) dan jalankan seluruh isi `schema.sql` di **SQL Editor** (sudah mencakup tabel, sequence ID, kebijakan RLS, dan bucket Storage `gear-images`).
   - Aktifkan **Authentication → Providers → Email** (pastikan template OTP `{{ .Token }}` aktif).
   - Isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` pada file `.env` (lokal) atau Environment Variables (Vercel).
4. **Push ke GitHub**: Unggah repositori ini ke akun GitHub tim Anda.
5. **Deploy ke Vercel**: Impor repositori di [Vercel](https://vercel.com), masukkan environment variables Supabase, lalu klik **Deploy** untuk mendapatkan domain `*.vercel.app`.
