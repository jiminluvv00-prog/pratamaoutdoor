import React, { useMemo, useState } from 'react';
import { Download, Printer, Receipt, Search } from 'lucide-react';
import { RentalStatus, RentalTransaction, UserRole } from '../types/erp';
import { formatRupiah, getEffectiveRentalStatus, getTodayIso } from '../utils/rentalLogic';

interface HistoryViewProps {
  transactions: RentalTransaction[];
  role: UserRole;
  onOpenReceipt: (tx: RentalTransaction) => void;
  onGoToPos: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  transactions,
  role,
  onOpenReceipt,
  onGoToPos,
}) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | RentalStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const today = getTodayIso();

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      const effectiveStatus = getEffectiveRentalStatus(tx, today);
      const matchStatus = statusFilter === 'ALL' || effectiveStatus === statusFilter;
      const matchSearch =
        !q ||
        tx.id.toLowerCase().includes(q) ||
        tx.customerName.toLowerCase().includes(q) ||
        tx.customerWa.toLowerCase().includes(q);
      return matchStatus && matchSearch;
    });
  }, [transactions, statusFilter, searchQuery, today]);

  const totalCollected = useMemo(
    () =>
      filtered.reduce(
        (sum, tx) => sum + tx.amountPaid + (tx.returnRecord?.totalSettlementPaid || 0),
        0
      ),
    [filtered]
  );

  const handleExportCsv = () => {
    const headers = [
      'Nota',
      'Penyewa',
      'WhatsApp',
      'Jaminan',
      'Tgl Pinjam',
      'Tgl Kembali',
      'Durasi',
      'Total Sewa',
      'Metode',
      'Dibayar',
      'Denda/Kerusakan',
      'Status',
    ];
    const rows = filtered.map((tx) => [
      tx.id,
      `"${tx.customerName.replace(/"/g, '""')}"`,
      tx.customerWa,
      `${tx.identityType} Terverifikasi (Privasi)`,
      tx.startDate,
      tx.endDate,
      tx.days,
      tx.total,
      tx.paymentMethod,
      tx.amountPaid + (tx.returnRecord?.totalSettlementPaid || 0),
      (tx.returnRecord?.lateFine || 0) + (tx.returnRecord?.damageCost || 0),
      getEffectiveRentalStatus(tx, today),
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `laporan-sewagriya-${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section aria-label="Riwayat Transaksi dan Laporan">
      <div className="bg-white border border-[#dde8e3] rounded-[14px] p-[18px] shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="m-0 text-[19px] font-extrabold text-[#12261d]">
              Riwayat Transaksi &amp; Laporan
            </h2>
            <p className="text-[#6c7673] mt-1 mb-0">
              {role === 'pemilik'
                ? 'Pantau seluruh transaksi sewa, status pelunasan, dan ekspor laporan CSV/Cetak.'
                : 'Daftar transaksi penyewaan aktif dan selesai beserta cetak ulang nota digital.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            {role === 'pemilik' && (
              <>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="px-3 py-2 rounded-[10px] border border-[#dde8e3] bg-[#e4f3ed] text-[#0e4a38] text-[12.5px] font-bold inline-flex items-center gap-1.5 hover:bg-[#d2ece1] transition cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-2 rounded-[10px] border border-[#dde8e3] bg-white text-[#12261d] text-[12.5px] font-bold inline-flex items-center gap-1.5 hover:bg-[#f4f8f6] transition cursor-pointer whitespace-nowrap"
                >
                  <Printer className="w-4 h-4" />
                  Cetak Laporan
                </button>
              </>
            )}
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 no-print">
          <div className="flex flex-wrap gap-1.5">
            {(['ALL', 'Booking', 'Sedang Disewa', 'Selesai', 'Terlambat'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 rounded-[10px] text-[12.5px] font-bold transition cursor-pointer whitespace-nowrap ${
                  statusFilter === status
                    ? 'bg-[#0e4a38] text-white'
                    : 'bg-[#f4f8f6] text-[#6c7673] hover:text-[#12261d]'
                }`}
              >
                {status === 'ALL' ? 'Semua' : status}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-[250px]">
            <Search className="w-4 h-4 text-[#6c7673] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari nota / penyewa..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-[10px] border border-[#dde8e3] bg-white pl-9 pr-3 py-2 text-[13px] outline-none focus:border-[#2f8060]"
            />
          </div>
        </div>

        {/* Summary Strip (Pemilik Only) */}
        {role === 'pemilik' && (
          <div className="mb-4 px-3.5 py-2.5 rounded-[10px] bg-[#e4f3ed] text-[#0e4a38] flex flex-wrap items-center justify-between gap-2 text-[13px] font-bold tabular-nums">
            <span>Menampilkan {filtered.length} transaksi</span>
            <span>Total Pemasukan Terkumpul: {formatRupiah(totalCollected)}</span>
          </div>
        )}

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-[#dde8e3] text-left text-[11px] uppercase tracking-wider text-[#6c7673]">
                <th className="py-2.5 px-2.5">Nota</th>
                <th className="py-2.5 px-2.5">Penyewa</th>
                <th className="py-2.5 px-2.5">Periode</th>
                <th className="py-2.5 px-2.5">Item</th>
                <th className="py-2.5 px-2.5">Total</th>
                <th className="py-2.5 px-2.5">Status</th>
                <th className="py-2.5 px-2.5 text-right no-print">Aksi</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#6c7673]">
                    <div className="font-bold text-[#12261d] mb-1">
                      {transactions.length === 0
                        ? 'Belum ada riwayat transaksi.'
                        : 'Tidak ada transaksi ditemukan untuk filter ini.'}
                    </div>
                    {transactions.length === 0 && (
                      <>
                        <p className="text-[12.5px] mb-3">
                          Catat penyewaan melalui menu Sewa (Kasir) agar riwayat dan laporan muncul
                          di sini.
                        </p>
                        <button
                          type="button"
                          onClick={onGoToPos}
                          className="px-4 py-2 rounded-[10px] text-white text-[12.5px] font-bold cursor-pointer hover:brightness-95 transition whitespace-nowrap no-print"
                          style={{ background: 'linear-gradient(135deg, #2a7a5a, #44a585)' }}
                        >
                          Buat Transaksi Pertama
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => (
                  <tr
                    key={tx.id}
                    className="border-b border-[#dde8e3] last:border-b-0 hover:bg-[#f4f8f6]/70"
                  >
                    <td className="py-3 px-2.5 font-mono-num font-bold text-[#0e4a38] whitespace-nowrap">
                      {tx.id}
                    </td>
                    <td className="py-3 px-2.5">
                      <div className="font-bold text-[#12261d]">{tx.customerName}</div>
                      <div className="text-[11.5px] text-[#6c7673]">
                        Jaminan {tx.identityType} Terverifikasi
                      </div>
                    </td>
                    <td className="py-3 px-2.5 whitespace-nowrap">
                      <div>
                        {tx.startDate} → {tx.endDate}
                      </div>
                      <div className="text-[11.5px] text-[#6c7673]">{tx.days} hari</div>
                    </td>
                    <td className="py-3 px-2.5 max-w-[260px]">
                      <div className="truncate">
                        {tx.lines.map((l) => `${l.qty}× ${l.name}`).join(', ')}
                      </div>
                    </td>
                    <td className="py-3 px-2.5 whitespace-nowrap">
                      <div className="font-bold text-[#0e4a38]">{formatRupiah(tx.total)}</div>
                      <div className="text-[11.5px] text-[#6c7673]">{tx.paymentMethod}</div>
                    </td>
                    <td className="py-3 px-2.5 whitespace-nowrap">
                      {(() => {
                        const effectiveStatus = getEffectiveRentalStatus(tx, today);
                        return (
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md text-[11.5px] font-bold ${
                              effectiveStatus === 'Selesai'
                                ? 'bg-[#e4f3ed] text-[#0e4a38]'
                                : effectiveStatus === 'Booking'
                                ? 'bg-[#e0f2fe] text-[#0369a1]'
                                : effectiveStatus === 'Terlambat'
                                ? 'bg-[#fef2f2] text-[#b91c1c]'
                                : 'bg-[#fef3c7] text-[#92400e]'
                            }`}
                          >
                            {effectiveStatus}
                          </span>
                        );
                      })()}
                    </td>
                    <td className="py-3 px-2.5 text-right no-print">
                      <button
                        type="button"
                        onClick={() => onOpenReceipt(tx)}
                        className="px-2.5 py-1.5 rounded-[8px] bg-[#e4f3ed] text-[#0e4a38] font-bold text-[12px] inline-flex items-center gap-1 hover:bg-[#d2ece1] transition cursor-pointer whitespace-nowrap"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        Nota
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};
