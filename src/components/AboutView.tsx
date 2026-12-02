import React from 'react';
import {
  CheckCircle2,
  Lock,
  MapPin,
  Phone,
  QrCode,
  ShieldCheck,
  Tent,
} from 'lucide-react';
import { RENTAL_TERMS_PRATAMA, STORE_INFO } from '../data/seedData';

export const AboutView: React.FC = () => {
  return (
    <section aria-label="Tentang Aplikasi SewaGriya ERP" className="space-y-4">
      <div className="bg-white border border-[#dde8e3] rounded-[14px] p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#dde8e3]">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-[12px] bg-[#0e4a38] text-white grid place-items-center shrink-0">
              <Tent className="w-6 h-6" />
            </div>
            <div>
              <h2 className="m-0 text-[20px] font-extrabold text-[#12261d]">
                SewaGriya ERP · {STORE_INFO.name}
              </h2>
              <p className="m-0 text-[13px] text-[#6c7673]">
                Sistem Internal POS, Validasi QR Code, dan Inventaris Sewa Alat Outdoor
              </p>
            </div>
          </div>
          <span className="self-start sm:self-center px-3 py-1 rounded-[8px] bg-[#e4f3ed] text-[#0e4a38] font-mono-num font-bold text-[12px]">
            Versi 1.0 · Internal Toko
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
          {/* Profil Mitra & Operasional */}
          <div className="p-4 rounded-[12px] bg-[#f4f8f6] border border-[#dde8e3] space-y-2.5">
            <div className="text-[13.5px] font-extrabold text-[#0e4a38] flex items-center gap-1.5">
              <MapPin className="w-4 h-4" />
              Mitra Operasional Toko
            </div>
            <div className="space-y-1.5 text-[13px] text-[#12261d]">
              <div>
                <span className="text-[#6c7673]">Nama Usaha:</span>{' '}
                <strong>{STORE_INFO.name}</strong> ({STORE_INFO.igHandle})
              </div>
              <div>
                <span className="text-[#6c7673]">Lokasi:</span> {STORE_INFO.location}
              </div>
              <div className="flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-[#0e4a38]" />
                <span className="text-[#6c7673]">WhatsApp Toko:</span>{' '}
                <span className="font-mono-num font-bold">{STORE_INFO.whatsapp}</span>
              </div>
            </div>
          </div>

          {/* Privasi & Keamanan */}
          <div className="p-4 rounded-[12px] bg-[#f4f8f6] border border-[#7ecfb8] space-y-2.5">
            <div className="text-[13.5px] font-extrabold text-[#0e4a38] flex items-center gap-1.5">
              <Lock className="w-4 h-4" />
              Privasi Identitas &amp; Keamanan Akses
            </div>
            <ul className="m-0 pl-4 space-y-1.5 text-[12.5px] text-[#12261d]">
              <li>
                <strong>Nomor KTP otomatis terhapus</strong> setelah pemesanan disimpan—sistem
                hanya mencatat status jaminan terverifikasi demi menjaga privasi penyewa.
              </li>
              <li>
                Akses aplikasi khusus staf internal (<strong>Kasir</strong> &amp;{' '}
                <strong>Pemilik Toko</strong>) dengan verifikasi kode OTP email dan Kode Otorisasi
                Toko saat mendaftar akun baru.
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Ringkasan Alur Kerja Kasir & QR */}
        <div className="bg-white border border-[#dde8e3] rounded-[14px] p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-[#0e4a38]" />
            <h3 className="m-0 text-[16px] font-extrabold text-[#12261d]">
              Alur Kerja Standar &amp; Verifikasi QR
            </h3>
          </div>
          <ol className="m-0 pl-5 space-y-2 text-[13px] text-[#12261d]">
            <li>
              <strong>Cek Tanggal &amp; Katalog:</strong> Tentukan tanggal pinjam dan selesai agar
              sistem mengunci stok tersedia dan mencegah bentrok jadwal.
            </li>
            <li>
              <strong>Input Penyewa di Kasir:</strong> Masukkan nama, WhatsApp, serta cek fisik
              jaminan KTP/SIM/KTM (nomor KTP tidak disimpan setelah transaksi dibuat).
            </li>
            <li>
              <strong>Scan QR Serah Terima:</strong> Mode <em>Ambil Sekarang</em> mewajibkan scan
              stiker QR seluruh unit sebelum nota terbit; mode <em>Booking</em> melakukan scan saat
              pengambilan di menu <strong>Pengembalian</strong>.
            </li>
            <li>
              <strong>Scan QR Pengembalian:</strong> Saat alat kembali, pindai ulang stiker QR
              untuk mencocokkan unit, menghitung denda otomatis, dan memulihkan stok.
            </li>
          </ol>
        </div>

        {/* Ketentuan Sewa Toko */}
        <div className="bg-white border border-[#dde8e3] rounded-[14px] p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#0e4a38]" />
            <h3 className="m-0 text-[16px] font-extrabold text-[#12261d]">
              Ketentuan Sewa Pratama Outdoor
            </h3>
          </div>
          <ul className="m-0 p-0 list-none space-y-2">
            {RENTAL_TERMS_PRATAMA.map((term) => (
              <li key={term} className="flex items-start gap-2 text-[13px] text-[#12261d]">
                <CheckCircle2 className="w-4 h-4 text-[#2f8060] shrink-0 mt-0.5" />
                <span>{term}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
};
