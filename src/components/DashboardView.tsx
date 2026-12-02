import React, { useMemo } from 'react';
import { Activity, AlertCircle, BarChart3, Layers, Wallet } from 'lucide-react';
import { GearItem, RentalTransaction } from '../types/erp';
import { calculateLateDays, formatRupiah, getTodayIso } from '../utils/rentalLogic';

interface DashboardViewProps {
  items: GearItem[];
  transactions: RentalTransaction[];
  onSwitchTab: (tab: 'catalog' | 'pos' | 'returns' | 'history') => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  items,
  transactions,
  onSwitchTab,
}) => {
  const today = getTodayIso();

  const metrics = useMemo(() => {
    let totalRevenue = 0;
    let activeCount = 0;
    let unitsOut = 0;
    let pendingSettlementAndFines = 0;

    for (const tx of transactions) {
      const settlementPaid = tx.returnRecord?.totalSettlementPaid || 0;
      totalRevenue += tx.amountPaid + settlementPaid;

      if (tx.status !== 'Selesai') {
        activeCount += 1;
        for (const line of tx.lines) {
          unitsOut += line.qty;
        }
        const lateDays = calculateLateDays(tx.endDate, today);
        const dailyRate = tx.lines.reduce(
          (sum, l) => sum + (l.isFlat ? 0 : l.unitPrice * l.qty),
          0
        );
        pendingSettlementAndFines += tx.remainingBalance + lateDays * dailyRate;
      }
    }

    const totalStock = items
      .filter((it) => it.isActive !== false)
      .reduce((sum, it) => sum + it.stock, 0);
    const availableUnits = Math.max(0, totalStock - unitsOut);

    // Top rented gear aggregation
    const popularityMap = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const tx of transactions) {
      for (const l of tx.lines) {
        const cur = popularityMap.get(l.name) || { name: l.name, qty: 0, revenue: 0 };
        cur.qty += l.qty;
        cur.revenue += l.lineTotal;
        popularityMap.set(l.name, cur);
      }
    }
    const topGear = [...popularityMap.values()]
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 6);

    // Category revenue breakdown
    const itemCatMap = new Map(items.map((it) => [it.id, it.category]));
    const categoryRevenue = new Map<string, number>();
    for (const tx of transactions) {
      for (const l of tx.lines) {
        const cat = itemCatMap.get(l.itemId) || 'Lainnya';
        categoryRevenue.set(cat, (categoryRevenue.get(cat) || 0) + l.lineTotal);
      }
    }
    const catBars = [...categoryRevenue.entries()]
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);

    return {
      totalRevenue,
      activeCount,
      unitsOut,
      availableUnits,
      totalStock,
      pendingSettlementAndFines,
      topGear,
      catBars,
    };
  }, [items, transactions, today]);

  const maxGearQty = Math.max(1, ...metrics.topGear.map((g) => g.qty));
  const maxCatRev = Math.max(1, ...metrics.catBars.map((c) => c.amount));

  return (
    <section aria-label="Dashboard Operasional Pemilik">
      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 mb-4">
        <div className="bg-white border border-[#dde8e3] rounded-[14px] p-4 shadow-xs">
          <div className="flex items-center justify-between text-[#6c7673] text-[12px] font-semibold">
            <span>Total Pendapatan Masuk</span>
            <Wallet className="w-4 h-4 text-[#2f8060]" />
          </div>
          <div className="text-[22px] font-extrabold text-[#0e4a38] mt-1.5 tabular-nums">
            {formatRupiah(metrics.totalRevenue)}
          </div>
          <div className="text-[12px] text-[#6c7673] mt-1">
            Dari {transactions.length} transaksi tercatat
          </div>
        </div>

        <div className="bg-white border border-[#dde8e3] rounded-[14px] p-4 shadow-xs">
          <div className="flex items-center justify-between text-[#6c7673] text-[12px] font-semibold">
            <span>Transaksi Aktif</span>
            <Activity className="w-4 h-4 text-[#2f8060]" />
          </div>
          <div className="text-[22px] font-extrabold text-[#12261d] mt-1.5 tabular-nums">
            {metrics.activeCount} Nota
          </div>
          <button
            type="button"
            onClick={() => onSwitchTab('returns')}
            className="text-[12px] text-[#0e4a38] font-bold mt-1 hover:underline cursor-pointer"
          >
            Lihat pengembalian →
          </button>
        </div>

        <div className="bg-white border border-[#dde8e3] rounded-[14px] p-4 shadow-xs">
          <div className="flex items-center justify-between text-[#6c7673] text-[12px] font-semibold">
            <span>Alat Tersedia vs Disewa</span>
            <Layers className="w-4 h-4 text-[#2f8060]" />
          </div>
          <div className="text-[22px] font-extrabold text-[#12261d] mt-1.5 tabular-nums">
            {metrics.availableUnits} / {metrics.totalStock} Unit
          </div>
          <div className="text-[12px] text-[#6c7673] mt-1 tabular-nums">
            {metrics.unitsOut} unit sedang berada di penyewa
          </div>
        </div>

        <div className="bg-white border border-[#dde8e3] rounded-[14px] p-4 shadow-xs">
          <div className="flex items-center justify-between text-[#6c7673] text-[12px] font-semibold">
            <span>Pelunasan &amp; Estimasi Denda</span>
            <AlertCircle className="w-4 h-4 text-[#b45309]" />
          </div>
          <div className="text-[22px] font-extrabold text-[#b45309] mt-1.5 tabular-nums">
            {formatRupiah(metrics.pendingSettlementAndFines)}
          </div>
          <div className="text-[12px] text-[#6c7673] mt-1">
            Sisa DP 50% + estimasi telat berjalan
          </div>
        </div>
      </div>

      {/* Analytics Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-[#dde8e3] rounded-[14px] p-[18px] shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="m-0 text-[16px] font-extrabold text-[#12261d] flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#2f8060]" />
              Alat Paling Sering Disewa
            </h3>
            <span className="text-[12px] text-[#6c7673]">Berdasarkan unit</span>
          </div>

          {metrics.topGear.length === 0 ? (
            <div className="py-10 text-center text-[13px] text-[#6c7673] border border-dashed border-[#dde8e3] rounded-[10px] bg-[#f4f8f6]">
              Belum ada data penyewaan. Grafik alat terlaris akan terisi otomatis setelah transaksi
              pertama dicatat.
            </div>
          ) : (
            <div className="space-y-3">
              {metrics.topGear.map((item) => {
                const pct = Math.round((item.qty / maxGearQty) * 100);
                return (
                  <div key={item.name} className="space-y-1">
                    <div className="flex justify-between text-[12.5px] gap-2">
                      <span className="font-semibold text-[#12261d] truncate">{item.name}</span>
                      <span className="font-mono-num text-[#0e4a38] font-bold shrink-0">
                        {item.qty} unit · {formatRupiah(item.revenue)}
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-[#e4f3ed] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${pct}%`,
                          background: 'linear-gradient(90deg, #0e4a38, #2f8060)',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white border border-[#dde8e3] rounded-[14px] p-[18px] shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="m-0 text-[16px] font-extrabold text-[#12261d]">
              Kontribusi Pendapatan per Kategori
            </h3>
            <button
              type="button"
              onClick={() => onSwitchTab('history')}
              className="text-[12px] font-bold text-[#0e4a38] hover:underline cursor-pointer"
            >
              Buka Laporan →
            </button>
          </div>

          {metrics.catBars.length === 0 ? (
            <div className="py-10 text-center text-[13px] text-[#6c7673] border border-dashed border-[#dde8e3] rounded-[10px] bg-[#f4f8f6]">
              Belum ada kontribusi pendapatan kategori. Mulai transaksi baru di{' '}
              <button
                type="button"
                onClick={() => onSwitchTab('pos')}
                className="font-bold text-[#0e4a38] underline cursor-pointer"
              >
                Kasir POS
              </button>
              .
            </div>
          ) : (
            <div className="space-y-3">
              {metrics.catBars.map((bar) => {
                const pct = Math.round((bar.amount / maxCatRev) * 100);
                return (
                  <div key={bar.category} className="space-y-1">
                    <div className="flex justify-between text-[12.5px] gap-2">
                      <span className="font-semibold text-[#12261d]">{bar.category}</span>
                      <span className="font-mono-num font-bold text-[#12261d]">
                        {formatRupiah(bar.amount)}
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-[#f4f8f6] border border-[#dde8e3] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#2f8060]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
