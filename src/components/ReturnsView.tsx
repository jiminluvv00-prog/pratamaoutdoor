import React, { useMemo, useState } from 'react';
import { Camera, CheckCircle2, Clock, PackageCheck, QrCode, Search } from 'lucide-react';
import { RentalTransaction } from '../types/erp';
import {
  calculateLateDays,
  findActiveRentalsByQr,
  formatRupiah,
  getTodayIso,
  parseQrScanPayload,
} from '../utils/rentalLogic';
import { QrScannerModal } from './QrScannerModal';

interface ReturnsViewProps {
  transactions: RentalTransaction[];
  onOpenPickupModal: (tx: RentalTransaction, preverifiedQr?: string) => void;
  onOpenReturnModal: (tx: RentalTransaction, preverifiedQr?: string) => void;
  onOpenReceipt: (tx: RentalTransaction) => void;
  onGoToPos: () => void;
}

export const ReturnsView: React.FC<ReturnsViewProps> = ({
  transactions,
  onOpenPickupModal,
  onOpenReturnModal,
  onOpenReceipt,
  onGoToPos,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [qrBanner, setQrBanner] = useState('');
  const today = getTodayIso();

  const activeRentals = useMemo(() => {
    const raw = searchQuery.trim();
    const q = raw.toLowerCase();
    const parsedCode = parseQrScanPayload(raw).toLowerCase();
    return transactions
      .filter((tx) => tx.status !== 'Selesai')
      .filter((tx) => {
        if (!q) return true;
        return (
          tx.id.toLowerCase().includes(q) ||
          tx.customerName.toLowerCase().includes(q) ||
          tx.customerWa.toLowerCase().includes(q) ||
          tx.lines.some(
            (l) =>
              l.qrCode.toLowerCase().includes(q) ||
              (parsedCode && l.qrCode.toLowerCase() === parsedCode)
          )
        );
      });
  }, [transactions, searchQuery]);

  const handleReturnQrDetected = (rawCode: string) => {
    const code = parseQrScanPayload(rawCode);
    if (!code) return;
    const matches = findActiveRentalsByQr(transactions, code);
    if (matches.length === 1) {
      setQrBanner('');
      setSearchQuery('');
      const target = matches[0];
      if (target.status === 'Booking') {
        onOpenPickupModal(target, code);
      } else {
        onOpenReturnModal(target, code);
      }
      return;
    }
    setSearchQuery(code);
    if (matches.length > 1) {
      setQrBanner(
        `Ditemukan ${matches.length} transaksi aktif berisi unit ${code}. Pilih nota penyewa di bawah.`
      );
    } else {
      setQrBanner(`Tidak ada booking atau penyewaan aktif yang memakai kode QR ${code}.`);
    }
  };

  return (
    <section aria-label="Serah Terima dan Pengembalian">
      <div className="bg-white border border-[#dde8e3] rounded-[14px] p-[18px] shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="m-0 text-[19px] font-extrabold text-[#12261d]">
              Serah Terima &amp; Pengembalian Alat
            </h2>
            <p className="text-[#6c7673] mt-1 mb-0">
              Pindai stiker QR untuk serah terima Booking (saat ambil) maupun pengembalian alat
              (saat selesai sewa).
            </p>
          </div>
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
            <div className="relative flex-1 sm:w-[230px]">
              <Search className="w-4 h-4 text-[#6c7673] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari nota / nama / QR..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setQrBanner('');
                }}
                className="w-full rounded-[10px] border border-[#dde8e3] bg-white pl-9 pr-3 py-2 text-[13.5px] outline-none focus:border-[#2f8060] focus:ring-3 focus:ring-[#e4f3ed]"
              />
            </div>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="px-3.5 py-2 rounded-[10px] border border-[#7ecfb8] bg-[#e4f3ed] text-[#0e4a38] text-[12.5px] font-bold inline-flex items-center gap-1.5 hover:bg-[#d2ece1] transition cursor-pointer whitespace-nowrap"
            >
              <Camera className="w-4 h-4" />
              Scan QR Ambil / Kembali
            </button>
          </div>
        </div>

        {qrBanner && (
          <div className="mb-3 p-3 rounded-[10px] bg-[#e4f3ed] border border-[#7ecfb8] text-[#0e4a38] text-[12.5px] font-semibold flex items-center justify-between gap-2">
            <span>{qrBanner}</span>
            <button
              type="button"
              onClick={() => {
                setQrBanner('');
                setSearchQuery('');
              }}
              className="text-[12px] underline cursor-pointer shrink-0"
            >
              Reset
            </button>
          </div>
        )}

        {activeRentals.length === 0 ? (
          <div className="py-12 px-4 text-center border border-dashed border-[#dde8e3] rounded-[12px] bg-[#f4f8f6]">
            <CheckCircle2 className="w-8 h-8 text-[#2f8060] mx-auto mb-2" />
            <div className="font-bold text-[#12261d]">
              {searchQuery
                ? 'Tidak ada sewa atau booking aktif yang cocok dengan pencarian.'
                : transactions.length === 0
                ? 'Belum ada booking atau penyewaan aktif.'
                : 'Semua alat sudah dikembalikan.'}
            </div>
            <p className="text-[#6c7673] text-[13px] mt-1 mb-4">
              Transaksi baru atau booking yang diproses di Kasir POS akan muncul di sini hingga
              serah terima dan pengembalian selesai.
            </p>
            {!searchQuery && (
              <button
                type="button"
                onClick={onGoToPos}
                className="px-4 py-2 rounded-[10px] text-white text-[13px] font-bold cursor-pointer hover:brightness-95 transition whitespace-nowrap"
                style={{ background: 'linear-gradient(135deg, #2a7a5a, #44a585)' }}
              >
                Buka Sewa (Kasir)
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {activeRentals.map((tx) => {
              const isBooking = tx.status === 'Booking';
              const lateDays = isBooking ? 0 : calculateLateDays(tx.endDate, today);
              const isLate = !isBooking && (lateDays > 0 || tx.status === 'Terlambat');

              return (
                <article
                  key={tx.id}
                  className="border border-[#dde8e3] rounded-[12px] p-4 bg-white hover:border-[#2f8060] transition flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num font-bold text-[13.5px] text-[#0e4a38]">
                        {tx.id}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11.5px] font-bold whitespace-nowrap ${
                          isBooking
                            ? 'bg-[#e0f2fe] text-[#0369a1]'
                            : isLate
                            ? 'bg-[#fef2f2] text-[#b91c1c]'
                            : 'bg-[#fef3c7] text-[#92400e]'
                        }`}
                      >
                        {isBooking
                          ? 'Booking · Menunggu Ambil'
                          : isLate
                          ? `Terlambat (${lateDays} hari)`
                          : 'Sedang Disewa'}
                      </span>
                      <span className="text-[12px] text-[#0e4a38] font-semibold">
                        Jaminan {tx.identityType} Terverifikasi
                      </span>
                    </div>

                    <div className="font-bold text-[15px] text-[#12261d]">
                      {tx.customerName}{' '}
                      <span className="font-normal text-[13px] text-[#6c7673] font-mono-num">
                        · {tx.customerWa}
                      </span>
                    </div>

                    <div className="text-[12.5px] text-[#6c7673] flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        Periode: {tx.startDate} s/d {tx.endDate} ({tx.days} hari)
                      </span>
                      <span>
                        Alat: {tx.lines.map((l) => `${l.qty}× ${l.name}`).join(', ')}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-start sm:items-center lg:items-end xl:items-center justify-between gap-3 shrink-0 border-t lg:border-t-0 pt-3 lg:pt-0 border-[#dde8e3]">
                    <div className="text-left lg:text-right tabular-nums">
                      <div className="text-[12px] text-[#6c7673]">
                        Total {formatRupiah(tx.total)} ({tx.paymentMethod})
                      </div>
                      <div className="font-extrabold text-[15px] text-[#0e4a38]">
                        Sisa Tagihan: {formatRupiah(tx.remainingBalance)}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenReceipt(tx)}
                        className="px-3 py-2 rounded-[10px] border border-[#dde8e3] bg-[#f4f8f6] text-[#12261d] text-[12.5px] font-bold hover:bg-[#e4f3ed] transition cursor-pointer whitespace-nowrap"
                      >
                        Lihat Nota
                      </button>
                      {isBooking ? (
                        <button
                          type="button"
                          onClick={() => onOpenPickupModal(tx)}
                          className="px-3.5 py-2 rounded-[10px] bg-[#0369a1] text-white text-[12.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer hover:brightness-95 transition whitespace-nowrap"
                        >
                          <QrCode className="w-4 h-4" />
                          Serah Terima (Scan QR)
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onOpenReturnModal(tx)}
                          className="px-3.5 py-2 rounded-[10px] text-white text-[12.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer hover:brightness-95 transition whitespace-nowrap"
                          style={{ background: 'linear-gradient(135deg, #2a7a5a, #44a585)' }}
                        >
                          <PackageCheck className="w-4 h-4" />
                          Proses Pengembalian
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <QrScannerModal
        isOpen={scannerOpen}
        title="Scan QR Serah Terima / Pengembalian"
        subtitle="Pindai stiker QR alat yang diambil (Booking) atau dikembalikan penyewa."
        onDetected={handleReturnQrDetected}
        onClose={() => setScannerOpen(false)}
      />
    </section>
  );
};
