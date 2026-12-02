import React, { useMemo, useState } from 'react';
import { Archive, ArchiveRestore, Edit2, Plus, QrCode, Search } from 'lucide-react';
import { GEAR_CATEGORIES } from '../data/seedData';
import { CartMap, GearItem, RentalTransaction, UserRole } from '../types/erp';
import {
  calculateAvailableStockForRange,
  calculateBookedQuantityForRange,
  formatRupiah,
} from '../utils/rentalLogic';
import { GearImage } from './GearImage';

interface CatalogViewProps {
  items: GearItem[];
  transactions: RentalTransaction[];
  cart: CartMap;
  startDate: string;
  endDate: string;
  role: UserRole;
  onAddToCart: (itemId: number) => void;
  onOpenQr: (item: GearItem) => void;
  onOpenCreateItem: () => void;
  onOpenEditItem: (item: GearItem) => void;
  onToggleArchiveItem: (item: GearItem) => void;
}

export const CatalogView: React.FC<CatalogViewProps> = ({
  items,
  transactions,
  cart,
  startDate,
  endDate,
  role,
  onAddToCart,
  onOpenQr,
  onOpenCreateItem,
  onOpenEditItem,
  onToggleArchiveItem,
}) => {
  const [sortOrder, setSortOrder] = useState<'' | 'a' | 'd'>('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const archivedCount = useMemo(
    () => items.filter((it) => it.isActive === false).length,
    [items]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = items.filter((item) => {
      const isArchived = item.isActive === false;
      if (isArchived && !(role === 'pemilik' && showArchived)) {
        return false;
      }
      const matchCat = !selectedCategory || item.category === selectedCategory;
      const matchQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.qrCode.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return matchCat && matchQuery;
    });
    if (sortOrder === 'a') {
      return [...list].sort((a, b) => a.price - b.price);
    }
    if (sortOrder === 'd') {
      return [...list].sort((a, b) => b.price - a.price);
    }
    return list;
  }, [items, searchQuery, selectedCategory, sortOrder, role, showArchived]);

  return (
    <section aria-label="Katalog Alat Outdoor">
      <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-4 items-start">
        {/* Left Filter Sidebar matching reference HTML */}
        <aside className="bg-white border border-[#dde8e3] rounded-[14px] p-[18px] shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
          <div className="sm:col-span-2 lg:col-span-1 flex items-center justify-between gap-2">
            <h3 className="m-0 text-[15px] font-bold text-[#12261d]">Filter Data</h3>
            {role === 'pemilik' && (
              <button
                type="button"
                onClick={onOpenCreateItem}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[12px] font-bold bg-[#e4f3ed] text-[#0e4a38] hover:bg-[#d2ece1] transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Alat
              </button>
            )}
          </div>

          <div>
            <label
              htmlFor="catalog-sort"
              className="block text-[12px] font-semibold text-[#6c7673] mb-1.5"
            >
              Urutkan harga
            </label>
            <select
              id="catalog-sort"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as '' | 'a' | 'd')}
              className="w-full rounded-[10px] border border-[#dde8e3] bg-white px-3 py-2.5 text-[13.5px] text-[#12261d] outline-none focus:border-[#2f8060] focus:ring-3 focus:ring-[#e4f3ed]"
            >
              <option value="">Urutkan Harga</option>
              <option value="a">Termurah</option>
              <option value="d">Termahal</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="catalog-category"
              className="block text-[12px] font-semibold text-[#6c7673] mb-1.5"
            >
              Kategori
            </label>
            <select
              id="catalog-category"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full rounded-[10px] border border-[#dde8e3] bg-white px-3 py-2.5 text-[13.5px] text-[#12261d] outline-none focus:border-[#2f8060] focus:ring-3 focus:ring-[#e4f3ed]"
            >
              <option value="">Semua kategori</option>
              {GEAR_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2 lg:col-span-1">
            <label
              htmlFor="catalog-search"
              className="block text-[12px] font-semibold text-[#6c7673] mb-1.5"
            >
              Input Pencarian
            </label>
            <input
              id="catalog-search"
              type="text"
              placeholder="Nama alat / kode QR..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-[10px] border border-[#dde8e3] bg-white px-3 py-2.5 text-[13.5px] text-[#12261d] outline-none focus:border-[#2f8060] focus:ring-3 focus:ring-[#e4f3ed]"
            />
          </div>

          {role === 'pemilik' && archivedCount > 0 && (
            <label className="sm:col-span-2 lg:col-span-1 flex items-center gap-2 text-[12.5px] font-semibold text-[#4c6158] cursor-pointer select-none pt-0.5">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
                className="accent-[#0e4a38] w-4 h-4 rounded cursor-pointer"
              />
              <span>Tampilkan Diarsipkan ({archivedCount})</span>
            </label>
          )}

          <button
            type="button"
            onClick={() => {
              if (searchQuery || selectedCategory || sortOrder) {
                setSearchQuery('');
                setSelectedCategory('');
                setSortOrder('');
              }
            }}
            className="sm:col-span-2 lg:col-span-1 w-full py-2.5 px-4 rounded-[10px] font-bold text-white text-[13.5px] flex items-center justify-center gap-1.5 cursor-pointer transition hover:brightness-95"
            style={{ background: 'linear-gradient(135deg, #2a7a5a, #44a585)' }}
          >
            <Search className="w-4 h-4" />
            <span>{searchQuery || selectedCategory || sortOrder ? 'Reset Filter' : 'Tampilkan Semua'}</span>
          </button>
        </aside>

        {/* Product Grid */}
        <div>
          {filteredItems.length === 0 ? (
            <div className="bg-white border border-[#dde8e3] rounded-[14px] p-10 text-center text-[#6c7673]">
              Alat tidak ditemukan untuk kata kunci atau kategori tersebut.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {filteredItems.map((item) => {
                const bookedCount = calculateBookedQuantityForRange(
                  item.id,
                  startDate,
                  endDate,
                  transactions
                );
                const available = calculateAvailableStockForRange(
                  item,
                  startDate,
                  endDate,
                  transactions,
                  cart
                );
                const isArchived = item.isActive === false;
                const isMaintenance = item.condition !== 'Baik';

                return (
                  <article
                    key={item.id}
                    className={`bg-white border border-[#dde8e3] rounded-[14px] overflow-hidden flex flex-col transition duration-150 hover:-translate-y-0.5 hover:shadow-[0_8px_20px_rgba(14,74,56,0.14)] hover:border-[#2f8060] ${
                      isArchived ? 'opacity-75' : ''
                    }`}
                  >
                    <div className="relative bg-[#082917]">
                      <GearImage
                        src={item.imageUrl}
                        alt={item.name}
                        className="w-full aspect-square object-cover block"
                      />
                      {isArchived && (
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-[6px] bg-[#12261d]/85 text-white text-[10.5px] font-bold">
                          Diarsipkan
                        </span>
                      )}
                    </div>

                    <div className="p-3 flex flex-col gap-1.5 flex-1">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#6c7673]">
                        <span className="font-mono-num truncate">{item.qrCode}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{item.category}</span>
                      </div>

                      <h3 className="m-0 text-[13.5px] font-bold leading-snug text-[#12261d]">
                        {item.name}
                      </h3>

                      <div
                        className={`text-[12px] tabular-nums ${
                          isArchived || isMaintenance || available === 0
                            ? 'text-[#b91c1c] font-semibold'
                            : available <= 2
                            ? 'text-[#b45309] font-semibold'
                            : 'text-[#6c7673]'
                        }`}
                      >
                        {isArchived
                          ? 'Status: Diarsipkan'
                          : isMaintenance
                          ? `Status: ${item.condition}`
                          : `Stok Tersisa : ${available} Item`}
                        {bookedCount > 0 && !isMaintenance && !isArchived && (
                          <span className="text-[#6c7673] font-normal">
                            {' '}
                            ({bookedCount} terbooking)
                          </span>
                        )}
                      </div>

                      <div className="font-extrabold text-[#0e4a38] text-[15px] tabular-nums mt-0.5">
                        {formatRupiah(item.price)}{' '}
                        <small className="font-medium text-[#6c7673] text-[12px]">
                          /{item.unit === 'pcs' ? 'isi ulang' : item.unit}
                        </small>
                      </div>

                      <div className="mt-auto pt-2 flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={available <= 0 || isMaintenance || isArchived}
                          onClick={() => onAddToCart(item.id)}
                          className={`flex-1 min-w-[78px] py-2 px-2.5 sm:px-3 rounded-[10px] font-bold text-[12.5px] transition whitespace-nowrap ${
                            available <= 0 || isMaintenance || isArchived
                              ? 'bg-[#dde8e3] text-[#6c7673] cursor-not-allowed'
                              : 'text-white cursor-pointer hover:brightness-95'
                          }`}
                          style={
                            available > 0 && !isMaintenance && !isArchived
                              ? { background: 'linear-gradient(135deg, #2a7a5a, #44a585)' }
                              : undefined
                          }
                        >
                          {isArchived
                            ? 'Nonaktif'
                            : isMaintenance
                            ? item.condition
                            : available <= 0
                            ? 'Habis'
                            : '+ Sewa'}
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenQr(item)}
                          title={`Lihat stiker QR ${item.qrCode}`}
                          aria-label={`QR Code ${item.name}`}
                          className="p-2 rounded-[10px] bg-[#e4f3ed] text-[#0e4a38] hover:bg-[#d2ece1] transition cursor-pointer shrink-0"
                        >
                          <QrCode className="w-4 h-4" />
                        </button>

                        {role === 'pemilik' && (
                          <>
                            <button
                              type="button"
                              onClick={() => onOpenEditItem(item)}
                              title={`Edit ${item.name}`}
                              aria-label={`Edit ${item.name}`}
                              className="p-2 rounded-[10px] bg-[#f4f8f6] border border-[#dde8e3] text-[#12261d] hover:bg-[#e4f3ed] transition cursor-pointer shrink-0"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleArchiveItem(item)}
                              title={isArchived ? `Aktifkan ${item.name}` : `Arsipkan ${item.name}`}
                              aria-label={
                                isArchived
                                  ? `Aktifkan kembali ${item.name}`
                                  : `Arsipkan ${item.name}`
                              }
                              className={`p-2 rounded-[10px] border transition cursor-pointer shrink-0 ${
                                isArchived
                                  ? 'bg-[#e4f3ed] border-[#7ecfb8] text-[#0e4a38] hover:bg-[#d2ece1]'
                                  : 'bg-[#fffbeb] border-[#fde68a] text-[#92400e] hover:bg-[#fef3c7]'
                              }`}
                            >
                              {isArchived ? (
                                <ArchiveRestore className="w-3.5 h-3.5" />
                              ) : (
                                <Archive className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
