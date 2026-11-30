# SewaGriya ERP – Pratama Outdoor Manado

Sistem ERP & Kasir POS penyewaan alat camping berbasis web untuk **Pratama Outdoor Manado** (`@sewaalatoudoormanado`, WhatsApp: `082188962084`).

## Fitur Utama
- **Login & RBAC (`Kasir` & `Pemilik`)**: Akses cepat 1-klik (`kasir`/`kasir123`, `pemilik`/`pemilik123`) serta form login standar.
- **Anti-Double Booking**: Ketersediaan stok dihitung otomatis berdasarkan irisan rentang tanggal pinjam & kembali.
- **Kasir POS & Diskon Otomatis**: Input identitas jaminan (KTP/SIM/KTM), verifikasi QR unit, diskon otomatis **10%** untuk total sewa > **Rp 100.000**, opsi **DP 50%** atau **Lunas**, serta Nota Digital + kirim WhatsApp.
- **QR Code Unit & Pengembalian**: Cetak stiker QR unik per alat, proses pengembalian dengan hitung denda keterlambatan harian otomatis, biaya kerusakan, pelunasan sisa DP, dan pemulihan stok.
- **Rekomendasi Paket Cerdas**: Mesin rekomendasi berbasis aturan (*Rule-Based Decision Engine*) yang langsung mengisi keranjang POS dalam 1 klik.
- **Dashboard Pemilik, Laporan & Tab UAT**: KPI pendapatan, grafik tren alat terlaris, ekspor CSV/cetak laporan, serta checklist User Acceptance Testing (UAT) & form umpan balik Mitra DUDI.

## Menjalankan di Lokal & Deploy ke Vercel (5 Langkah)
1. **Instal dependensi**: `npm install`
2. **Jalankan mode pengembangan lokal**: `npm run dev` (aplikasi berjalan langsung menggunakan mode fallback `localStorage` + seed data).
3. **(Opsional) Hubungkan Supabase**: Buat proyek gratis di [Supabase](https://supabase.com), jalankan isi file `schema.sql` di SQL Editor, lalu salin URL & Anon Key ke `.env` (`NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_ANON_KEY`).
4. **Push ke GitHub**: Unggah repositori ini ke akun GitHub tim Anda.
5. **Deploy ke Vercel**: Impor repositori di [Vercel](https://vercel.com), isi environment variables Supabase jika digunakan, lalu klik **Deploy** untuk mendapatkan domain `*.vercel.app`.
