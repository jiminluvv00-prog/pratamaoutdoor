import React, { useEffect, useMemo, useState } from 'react';
import { Info, ShoppingCart, Sparkles } from 'lucide-react';
import {
  GearItem,
  PackageActivityType,
  RentalTransaction,
} from '../types/erp';
import {
  calculateAvailableBeforeCart,
  formatRupiah,
  generatePackageRecommendation,
  getOffsetIso,
} from '../utils/rentalLogic';
import { GearImage } from './GearImage';

interface SmartPackageViewProps {
  items: GearItem[];
  transactions: RentalTransaction[];
  startDate: string;
  endDate: string;
  defaultDays: number;
  onApplyPackageToCart: (
    packageItems: { itemId: number; qty: number }[],
    days: number
  ) => void;
}

export const SmartPackageView: React.FC<SmartPackageViewProps> = ({
  items,
  transactions,
  startDate,
  defaultDays,
  onApplyPackageToCart,
}) => {
  const [people, setPeople] = useState(4);
  const [days, setDays] = useState(Math.max(1, defaultDays));
  const [activity, setActivity] = useState<PackageActivityType>('camp');

  useEffect(() => {
    setDays(Math.max(1, defaultDays));
  }, [defaultDays]);

  const previewEndDate = useMemo(() => getOffsetIso(days, startDate), [days, startDate]);

  const recommendation = useMemo(
    () => generatePackageRecommendation(people, days, activity, items),
    [people, days, activity, items]
  );

  const itemMap = useMemo(() => new Map(items.map((it) => [it.id, it])), [items]);

  const handleUseAll = () => {
    const payload = recommendation.items.map((rec) => ({
      itemId: rec.itemId,
      qty: rec.qty,
    }));
    onApplyPackageToCart(payload, recommendation.days);
  };

  return (
    <section aria-label="Rekomendasi Paket Camping Cerdas">
      <div className="grid grid-cols-1 lg:grid-cols-[0.9fr_1.1fr] gap-4 items-start">
        {/* Left Form Card */}
        <div className="bg-white border border-[#dde8e3] rounded-[14px] p-[18px] shadow-xs">
          <div className="flex items-center gap-2 mb-1">
            <Sparkles className="w-5 h-5 text-[#2f8060]" />
            <h2 className="m-0 text-[19px] font-extrabold text-[#12261d]">
              Rekomendasi Paket Cerdas
            </h2>
          </div>
          <p className="text-[#6c7673] mt-1 mb-4">
            Isi rencana perjalanan untuk mendapatkan saran perlengkapan yang pas dan hemat.
          </p>

          <div className="space-y-3.5">
            <div>
              <label
                htmlFor="ai-people"
                className="block text-[12px] font-semibold text-[#6c7673] mb-1.5"
              >
                Jumlah orang
              </label>
              <input
                id="ai-people"
                type="number"
                min={1}
                max={30}
                value={people}
                onChange={(e) => setPeople(Math.max(1, Math.min(30, Number(e.target.value) || 1)))}
                className="w-full rounded-[10px] border border-[#dde8e3] bg-white px-3 py-2.5 text-[14px] tabular-nums outline-none focus:border-[#2f8060] focus:ring-3 focus:ring-[#e4f3ed]"
              />
            </div>

            <div>
              <label
                htmlFor="ai-days"
                className="block text-[12px] font-semibold text-[#6c7673] mb-1.5"
              >
                Durasi (hari)
              </label>
              <input
                id="ai-days"
                type="number"
                min={1}
                max={14}
                value={days}
                onChange={(e) => setDays(Math.max(1, Math.min(14, Number(e.target.value) || 1)))}
                className="w-full rounded-[10px] border border-[#dde8e3] bg-white px-3 py-2.5 text-[14px] tabular-nums outline-none focus:border-[#2f8060] focus:ring-3 focus:ring-[#e4f3ed]"
              />
            </div>

            <div>
              <label
                htmlFor="ai-activity"
                className="block text-[12px] font-semibold text-[#6c7673] mb-1.5"
              >
                Jenis kegiatan
              </label>
              <select
                id="ai-activity"
                value={activity}
                onChange={(e) => setActivity(e.target.value as PackageActivityType)}
                className="w-full rounded-[10px] border border-[#dde8e3] bg-white px-3 py-2.5 text-[14px] outline-none focus:border-[#2f8060] focus:ring-3 focus:ring-[#e4f3ed]"
              >
                <option value="camp">Camping santai</option>
                <option value="hike">Pendakian gunung</option>
                <option value="family">Camping keluarga</option>
              </select>
            </div>
          </div>

          <div className="mt-4 p-3 rounded-[12px] bg-[#f4f8f6] border border-[#dde8e3] flex gap-2.5 items-start text-[12.5px] text-[#6c7673]">
            <Info className="w-4 h-4 text-[#0e4a38] shrink-0 mt-0.5" />
            <span>
              Rekomendasi perlengkapan dihitung otomatis berdasarkan jumlah peserta, kapasitas
              tenda, durasi sewa, dan jenis kegiatan agar perlengkapan pas dan hemat.
            </span>
          </div>
        </div>

        {/* Right Output Card */}
        <div className="bg-white border border-[#dde8e3] rounded-[14px] p-[18px] shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <span className="inline-block px-2.5 py-0.5 rounded-md bg-[#e4f3ed] text-[#0e4a38] text-[12px] font-bold mb-1">
                {recommendation.badgeLabel}
              </span>
              <h3 className="m-0 text-[18px] font-extrabold text-[#12261d]">
                {recommendation.title}
              </h3>
            </div>
            <div className="text-right tabular-nums">
              <div className="text-[12px] text-[#6c7673]">Estimasi Biaya</div>
              <div className="text-[18px] font-extrabold text-[#0e4a38]">
                {formatRupiah(recommendation.estimatedTotal)}
              </div>
              {recommendation.discount > 0 && (
                <div className="text-[11.5px] text-[#2f8060] font-semibold">
                  Hemat diskon 10% (−{formatRupiah(recommendation.discount)})
                </div>
              )}
            </div>
          </div>

          <div className="space-y-2 mb-4">
            {recommendation.items.map((rec) => {
              const gear = itemMap.get(rec.itemId);
              if (!gear) return null;
              const avail = calculateAvailableBeforeCart(
                gear,
                startDate,
                previewEndDate,
                transactions
              );
              const lineCost = gear.price * rec.qty * (gear.isFlat ? 1 : recommendation.days);
              const insufficient = avail < rec.qty;

              return (
                <div
                  key={rec.itemId}
                  className="flex items-start justify-between gap-3 p-2.5 border border-[#dde8e3] rounded-[12px]"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <GearImage
                      src={gear.imageUrl}
                      alt={gear.name}
                      className="w-[44px] h-[44px] rounded-[9px] object-cover shrink-0 bg-[#082917]"
                    />
                    <div className="min-w-0">
                      <div className="font-bold text-[13.5px] text-[#12261d]">
                        {rec.qty}× {gear.name}
                      </div>
                      <div className="text-[12px] text-[#6c7673] leading-snug mt-0.5">
                        {rec.reason}
                      </div>
                      {insufficient && (
                        <div className="text-[11.5px] text-[#b45309] font-semibold mt-0.5">
                          Stok tersedia tanggal ini: {avail} unit (akan disesuaikan otomatis).
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="font-bold text-[13px] text-[#0e4a38] tabular-nums shrink-0">
                    {formatRupiah(lineCost)}
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleUseAll}
            className="w-full py-3 px-4 rounded-[10px] font-bold text-white inline-flex items-center justify-center gap-2 cursor-pointer hover:brightness-95 transition whitespace-nowrap"
            style={{ background: 'linear-gradient(135deg, #2a7a5a, #44a585)' }}
          >
            <ShoppingCart className="w-4 h-4" />
            Masukkan Semua ke Keranjang POS
          </button>
        </div>
      </div>
    </section>
  );
};
