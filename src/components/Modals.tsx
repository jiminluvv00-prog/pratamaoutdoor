import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Camera,
  Check,
  CheckCircle2,
  Download,
  ImagePlus,
  Images,
  Link2,
  MessageCircle,
  Printer,
  QrCode,
  RotateCcw,
  X,
} from 'lucide-react';
import { GEAR_CATEGORIES, SEED_GEAR_ITEMS, STORE_INFO } from '../data/seedData';
import { compressImageFileToDataUrl } from '../utils/imageUpload';
import {
  DurationUnit,
  GearCategory,
  GearCondition,
  GearItem,
  RentalTransaction,
  ReturnCondition,
} from '../types/erp';
import {
  buildWhatsAppReceiptMessage,
  calculateReturnSettlement,
  formatRupiah,
  getTodayIso,
  normalizeWhatsAppNumber,
  parseQrScanPayload,
} from '../utils/rentalLogic';
import { GearImage } from './GearImage';
import { QrScannerModal } from './QrScannerModal';

/* 1. OFFICIAL RECEIPT MODAL */
interface ReceiptModalProps {
  transaction: RentalTransaction | null;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({ transaction, onClose }) => {
  if (!transaction) return null;
  const waHref = `https://wa.me/${normalizeWhatsAppNumber(
    transaction.customerWa
  )}?text=${encodeURIComponent(buildWhatsAppReceiptMessage(transaction))}`;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0b2317]/60 grid place-items-center p-4 print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-label="Nota Sewa Digital"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[440px] bg-white rounded-[16px] p-5 shadow-2xl max-h-[90vh] overflow-y-auto print:shadow-none print:max-h-none print:overflow-visible print:max-w-full print:border print:border-[#dde8e3]">
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-dashed border-[#dde8e3]">
          <div>
            <h3 className="m-0 text-[18px] font-extrabold text-[#12261d]">
              {STORE_INFO.name}
            </h3>
            <p className="m-0 text-[12px] text-[#6c7673]">
              {STORE_INFO.igHandle} · WA {STORE_INFO.whatsapp}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup nota"
            className="p-1.5 rounded-lg hover:bg-[#f4f8f6] text-[#6c7673] cursor-pointer no-print"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-3 space-y-1.5 text-[13px] tabular-nums">
          <div className="flex justify-between">
            <span className="text-[#6c7673]">No. Nota</span>
            <span className="font-mono-num font-bold text-[#0e4a38]">{transaction.id}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#6c7673]">Penyewa</span>
            <span className="font-bold text-[#12261d]">{transaction.customerName}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#6c7673]">Jaminan</span>
            <span className="font-semibold text-[#0e4a38]">
              {transaction.identityType} Terverifikasi (Privasi Dijaga)
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#6c7673]">Periode Sewa</span>
            <span>
              {transaction.startDate} → {transaction.endDate} ({transaction.days} hari)
            </span>
          </div>
        </div>

        <div className="my-3 py-3 border-y border-dashed border-[#dde8e3] space-y-1.5 text-[13px] tabular-nums">
          {transaction.lines.map((line) => (
            <div key={line.itemId} className="flex justify-between gap-2">
              <span className="text-[#12261d]">
                {line.qty}× {line.name}{' '}
                <span className="text-[11.5px] text-[#6c7673]">
                  ({formatRupiah(line.unitPrice)}/{line.unit})
                </span>
              </span>
              <span className="font-semibold shrink-0">{formatRupiah(line.lineTotal)}</span>
            </div>
          ))}
        </div>

        <div className="space-y-1.5 text-[13px] tabular-nums">
          <div className="flex justify-between">
            <span className="text-[#6c7673]">Subtotal</span>
            <span>{formatRupiah(transaction.subtotal)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#6c7673]">Diskon 10%</span>
            <span className="text-[#0e4a38] font-semibold">
              − {formatRupiah(transaction.discount)}
            </span>
          </div>
          <div className="flex justify-between text-[16px] font-extrabold text-[#0e4a38] pt-1">
            <span>Total Sewa</span>
            <span>{formatRupiah(transaction.total)}</span>
          </div>
          <div className="flex justify-between pt-1">
            <span className="text-[#6c7673]">Dibayar Awal ({transaction.paymentMethod})</span>
            <span className="font-bold">{formatRupiah(transaction.amountPaid)}</span>
          </div>
          {transaction.returnRecord ? (
            <>
              <div className="flex justify-between">
                <span className="text-[#6c7673]">Denda Telat ({transaction.returnRecord.lateDays} hari)</span>
                <span>{formatRupiah(transaction.returnRecord.lateFine)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6c7673]">Biaya Kerusakan</span>
                <span>{formatRupiah(transaction.returnRecord.damageCost)}</span>
              </div>
              <div className="flex justify-between font-bold text-[#0e4a38]">
                <span>Pelunasan Pengembalian</span>
                <span>{formatRupiah(transaction.returnRecord.totalSettlementPaid)}</span>
              </div>
            </>
          ) : (
            <div className="flex justify-between">
              <span className="text-[#6c7673]">Sisa Pelunasan Saat Kembali</span>
              <span className="font-bold text-[#b45309]">
                {formatRupiah(transaction.remainingBalance)}
              </span>
            </div>
          )}
        </div>

        <div className="mt-4 pt-3 border-t border-[#dde8e3] flex flex-wrap gap-2 no-print">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 py-2.5 px-3 rounded-[10px] border border-[#dde8e3] bg-[#f4f8f6] text-[#12261d] font-bold text-[12.5px] inline-flex items-center justify-center gap-1.5 hover:bg-[#e4f3ed] cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            Cetak Nota
          </button>
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 py-2.5 px-3 rounded-[10px] text-white font-bold text-[12.5px] inline-flex items-center justify-center gap-1.5 hover:brightness-95 whitespace-nowrap no-underline"
            style={{ background: 'linear-gradient(135deg, #2a7a5a, #44a585)' }}
          >
            <MessageCircle className="w-4 h-4" />
            Kirim WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
};

/* 2. QR STICKER MODAL */
interface QrStickerModalProps {
  item: GearItem | null;
  onClose: () => void;
}

export const QrStickerModal: React.FC<QrStickerModalProps> = ({ item, onClose }) => {
  const [qrDataUrl, setQrDataUrl] = useState('');

  useEffect(() => {
    if (!item) {
      setQrDataUrl('');
      return;
    }
    const payload = JSON.stringify({
      store: STORE_INFO.name,
      id: item.id,
      code: item.qrCode,
      name: item.name,
      price: item.price,
    });
    QRCode.toDataURL(payload, { width: 220, margin: 1 })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [item]);

  if (!item) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0b2317]/60 grid place-items-center p-4 print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-label="Stiker QR Code Alat"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[360px] bg-white rounded-[16px] p-5 shadow-2xl text-center print:shadow-none print:max-w-xs">
        <div className="flex items-center justify-between mb-3 no-print">
          <span className="font-extrabold text-[15px] text-[#12261d]">Stiker QR Unit</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal QR"
            className="p-1.5 rounded-lg hover:bg-[#f4f8f6] text-[#6c7673] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="border-2 border-dashed border-[#7ecfb8] rounded-[14px] p-4 bg-[#f4f8f6]">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#0e4a38]">
            {STORE_INFO.name}
          </div>
          {qrDataUrl && (
            <img
              src={qrDataUrl}
              alt={`QR Code ${item.qrCode}`}
              className="w-[170px] h-[170px] mx-auto my-2.5 rounded-lg bg-white p-1.5 border border-[#dde8e3]"
            />
          )}
          <div className="font-mono-num font-extrabold text-[15px] text-[#0e4a38]">
            {item.qrCode}
          </div>
          <div className="font-bold text-[14px] text-[#12261d] mt-0.5">{item.name}</div>
          <div className="text-[12.5px] text-[#6c7673] tabular-nums">
            {formatRupiah(item.price)} / {item.unit}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2 no-print">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 py-2.5 px-3 rounded-[10px] font-bold text-white text-[12.5px] inline-flex items-center justify-center gap-1.5 cursor-pointer hover:brightness-95 whitespace-nowrap"
            style={{ background: 'linear-gradient(135deg, #2a7a5a, #44a585)' }}
          >
            <Printer className="w-4 h-4" />
            Cetak Stiker
          </button>
          {qrDataUrl && (
            <a
              href={qrDataUrl}
              download={`${item.qrCode}.png`}
              className="flex-1 py-2.5 px-3 rounded-[10px] border border-[#7ecfb8] bg-[#e4f3ed] text-[#0e4a38] font-bold text-[12.5px] inline-flex items-center justify-center gap-1.5 hover:bg-[#d2ece1] whitespace-nowrap no-underline"
            >
              <Download className="w-4 h-4" />
              Unduh QR
            </a>
          )}
          <button
            type="button"
            onClick={onClose}
            className="py-2.5 px-3 rounded-[10px] border border-[#dde8e3] bg-white text-[#12261d] font-bold text-[12.5px] cursor-pointer hover:bg-[#f4f8f6]"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};

/* 3. GEAR CRUD FORM MODAL (PEMILIK) */
interface GearFormModalProps {
  isOpen: boolean;
  editingItem: GearItem | null;
  onClose: () => void;
  onSave: (data: Omit<GearItem, 'id'>, existingId?: number) => Promise<boolean> | boolean;
}

export const GearFormModal: React.FC<GearFormModalProps> = ({
  isOpen,
  editingItem,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<GearCategory>('Tenda');
  const [price, setPrice] = useState(15000);
  const [unit, setUnit] = useState<DurationUnit>('hari');
  const [isFlat, setIsFlat] = useState(false);
  const [stock, setStock] = useState(5);
  const [qrCode, setQrCode] = useState('');
  const [condition, setCondition] = useState<GearCondition>('Baik');
  const [imageUrl, setImageUrl] = useState('');
  const [photoTab, setPhotoTab] = useState<'upload' | 'gallery' | 'url'>('upload');
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [photoError, setPhotoError] = useState('');

  useEffect(() => {
    setPhotoError('');
    setIsProcessingPhoto(false);
    setIsSaving(false);
    if (editingItem) {
      setName(editingItem.name);
      setCategory(editingItem.category);
      setPrice(editingItem.price);
      setUnit(editingItem.unit);
      setIsFlat(Boolean(editingItem.isFlat));
      setStock(editingItem.stock);
      setQrCode(editingItem.qrCode);
      setCondition(editingItem.condition);
      setImageUrl(editingItem.imageUrl);
      if (editingItem.imageUrl.startsWith('data:image/')) {
        setPhotoTab('upload');
      } else if (SEED_GEAR_ITEMS.some((g) => g.imageUrl === editingItem.imageUrl)) {
        setPhotoTab('gallery');
      } else {
        setPhotoTab('url');
      }
    } else {
      setName('');
      setCategory('Tenda');
      setPrice(20000);
      setUnit('hari');
      setIsFlat(false);
      setStock(4);
      setQrCode(`PO-NEW-${String(Math.floor(100 + Math.random() * 899))}`);
      setCondition('Baik');
      setImageUrl('');
      setPhotoTab('upload');
    }
  }, [editingItem, isOpen]);

  if (!isOpen) return null;

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setPhotoError('');
    setIsProcessingPhoto(true);
    try {
      const compressed = await compressImageFileToDataUrl(file, {
        maxDimension: 640,
        quality: 0.78,
      });
      setImageUrl(compressed);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Gagal memproses foto.');
    } finally {
      setIsProcessingPhoto(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !qrCode.trim() || isProcessingPhoto || isSaving) return;
    setIsSaving(true);
    try {
      const ok = await onSave(
        {
          name: name.trim(),
          category,
          price: Math.max(1000, Number(price) || 1000),
          unit,
          isFlat,
          stock: Math.max(0, Number(stock) || 0),
          qrCode: qrCode.trim().toUpperCase(),
          condition,
          imageUrl: imageUrl.trim(),
          isActive: editingItem?.isActive ?? true,
        },
        editingItem?.id
      );
      if (ok) {
        onClose();
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0b2317]/60 grid place-items-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editingItem ? 'Edit Alat Outdoor' : 'Tambah Alat Outdoor'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[480px] bg-white rounded-[16px] p-5 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 className="m-0 text-[18px] font-extrabold text-[#12261d]">
            {editingItem ? 'Edit Data Alat' : 'Tambah Alat Baru'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form alat"
            className="p-1.5 rounded-lg hover:bg-[#f4f8f6] text-[#6c7673] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label
              htmlFor="gear-name"
              className="block text-[12px] font-semibold text-[#6c7673] mb-1"
            >
              Nama Alat
            </label>
            <input
              id="gear-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="mis. Sleeping Bag Polar"
              className="w-full rounded-[10px] border border-[#dde8e3] px-3 py-2 text-[13.5px] outline-none focus:border-[#2f8060]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="gear-cat"
                className="block text-[12px] font-semibold text-[#6c7673] mb-1"
              >
                Kategori
              </label>
              <select
                id="gear-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as GearCategory)}
                className="w-full rounded-[10px] border border-[#dde8e3] px-2.5 py-2 text-[13px] outline-none focus:border-[#2f8060]"
              >
                {GEAR_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="gear-qr"
                className="block text-[12px] font-semibold text-[#6c7673] mb-1"
              >
                Kode QR Unik
              </label>
              <input
                id="gear-qr"
                type="text"
                required
                value={qrCode}
                onChange={(e) => setQrCode(e.target.value)}
                className="w-full rounded-[10px] border border-[#dde8e3] px-3 py-2 text-[13px] font-mono-num outline-none focus:border-[#2f8060]"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label
                htmlFor="gear-price"
                className="block text-[12px] font-semibold text-[#6c7673] mb-1"
              >
                Harga (Rp)
              </label>
              <input
                id="gear-price"
                type="number"
                min={1000}
                step={1000}
                required
                value={price}
                onChange={(e) => setPrice(Number(e.target.value))}
                className="w-full rounded-[10px] border border-[#dde8e3] px-2.5 py-2 text-[13px] tabular-nums outline-none focus:border-[#2f8060]"
              />
            </div>
            <div>
              <label
                htmlFor="gear-unit"
                className="block text-[12px] font-semibold text-[#6c7673] mb-1"
              >
                Satuan
              </label>
              <select
                id="gear-unit"
                value={unit}
                onChange={(e) => {
                  const v = e.target.value as DurationUnit;
                  setUnit(v);
                  setIsFlat(v === 'pcs');
                }}
                className="w-full rounded-[10px] border border-[#dde8e3] px-2.5 py-2 text-[13px] outline-none focus:border-[#2f8060]"
              >
                <option value="hari">/ hari</option>
                <option value="malam">/ malam</option>
                <option value="pcs">/ pcs (flat)</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="gear-stock"
                className="block text-[12px] font-semibold text-[#6c7673] mb-1"
              >
                Stok Total
              </label>
              <input
                id="gear-stock"
                type="number"
                min={0}
                required
                value={stock}
                onChange={(e) => setStock(Number(e.target.value))}
                className="w-full rounded-[10px] border border-[#dde8e3] px-2.5 py-2 text-[13px] tabular-nums outline-none focus:border-[#2f8060]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="gear-condition"
              className="block text-[12px] font-semibold text-[#6c7673] mb-1"
            >
              Kondisi Alat
            </label>
            <select
              id="gear-condition"
              value={condition}
              onChange={(e) => setCondition(e.target.value as GearCondition)}
              className="w-full rounded-[10px] border border-[#dde8e3] px-2.5 py-2 text-[13px] outline-none focus:border-[#2f8060]"
            >
              <option value="Baik">Baik (Siap Sewa)</option>
              <option value="Perawatan">Perawatan</option>
              <option value="Rusak">Rusak</option>
            </select>
          </div>

          <div className="rounded-[12px] border border-[#dde8e3] bg-[#f8fbf9] p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {imageUrl.trim() ? (
                  <GearImage
                    src={imageUrl}
                    alt={name.trim() || 'Preview foto alat'}
                    className="w-14 h-14 rounded-[10px] object-cover shrink-0 bg-[#082917] border border-[#dde8e3]"
                  />
                ) : (
                  <div
                    aria-label="Belum ada foto produk"
                    className="w-14 h-14 rounded-[10px] border border-dashed border-[#7ecfb8] bg-[#e4f3ed]/60 text-[#0e4a38] grid place-items-center shrink-0"
                  >
                    <ImagePlus className="w-5 h-5 opacity-80" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-[12.5px] font-bold text-[#12261d]">Foto Produk</div>
                </div>
              </div>
              {imageUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setImageUrl('');
                    setPhotoError('');
                  }}
                  aria-label="Hapus foto produk"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#dde8e3] bg-white text-[11.5px] font-semibold text-[#6c7673] hover:text-[#b91c1c] hover:border-[#fecaca] cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  Hapus
                </button>
              )}
            </div>

            <div
              className="grid grid-cols-3 gap-1 rounded-[10px] bg-[#e4f3ed]/70 p-1"
              role="tablist"
              aria-label="Sumber foto produk"
            >
              <button
                type="button"
                role="tab"
                aria-selected={photoTab === 'upload'}
                onClick={() => setPhotoTab('upload')}
                className={`py-1.5 px-2 rounded-[8px] text-[12px] font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  photoTab === 'upload'
                    ? 'bg-white text-[#0e4a38] shadow-xs'
                    : 'text-[#4c6158] hover:text-[#0e4a38]'
                }`}
              >
                <ImagePlus className="w-3.5 h-3.5 shrink-0" />
                <span>Upload</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={photoTab === 'gallery'}
                onClick={() => setPhotoTab('gallery')}
                className={`py-1.5 px-2 rounded-[8px] text-[12px] font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  photoTab === 'gallery'
                    ? 'bg-white text-[#0e4a38] shadow-xs'
                    : 'text-[#4c6158] hover:text-[#0e4a38]'
                }`}
              >
                <Images className="w-3.5 h-3.5 shrink-0" />
                <span>Galeri</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={photoTab === 'url'}
                onClick={() => setPhotoTab('url')}
                className={`py-1.5 px-2 rounded-[8px] text-[12px] font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  photoTab === 'url'
                    ? 'bg-white text-[#0e4a38] shadow-xs'
                    : 'text-[#4c6158] hover:text-[#0e4a38]'
                }`}
              >
                <Link2 className="w-3.5 h-3.5 shrink-0" />
                <span>Link URL</span>
              </button>
            </div>

            {photoTab === 'upload' && (
              <div>
                <label
                  htmlFor="gear-image-upload"
                  className="flex flex-col items-center justify-center gap-1 rounded-[10px] border border-dashed border-[#7ecfb8] bg-white px-3 py-3.5 text-center cursor-pointer hover:bg-[#f4f8f6] transition"
                >
                  <div className="w-8 h-8 rounded-full bg-[#e4f3ed] text-[#0e4a38] grid place-items-center">
                    <ImagePlus className="w-4 h-4" />
                  </div>
                  <span className="text-[12.5px] font-bold text-[#0e4a38]">
                    {isProcessingPhoto
                      ? 'Memproses foto...'
                      : imageUrl.startsWith('data:image/')
                      ? 'Ganti Foto dari Galeri HP / Komputer'
                      : 'Pilih Foto dari Galeri HP / Komputer'}
                  </span>
                  <span className="text-[11px] text-[#6c7673]">
                    JPG, PNG, atau WebP • Otomatis disesuaikan ukurannya
                  </span>
                </label>
                <input
                  id="gear-image-upload"
                  type="file"
                  accept="image/*"
                  disabled={isProcessingPhoto}
                  onChange={handlePhotoUpload}
                  className="sr-only"
                />
              </div>
            )}

            {photoTab === 'gallery' && (
              <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5 max-h-[148px] overflow-y-auto p-0.5">
                {SEED_GEAR_ITEMS.map((preset) => {
                  const isSelected = imageUrl === preset.imageUrl;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setImageUrl(preset.imageUrl);
                        setPhotoError('');
                      }}
                      title={preset.name}
                      aria-label={`Pilih foto ${preset.name}`}
                      aria-pressed={isSelected}
                      className={`relative aspect-square rounded-[8px] overflow-hidden border-2 bg-[#082917] cursor-pointer transition ${
                        isSelected
                          ? 'border-[#2f8060] ring-2 ring-[#2f8060]/30'
                          : 'border-[#dde8e3] hover:border-[#7ecfb8]'
                      }`}
                    >
                      <GearImage
                        src={preset.imageUrl}
                        alt={preset.name}
                        className="w-full h-full object-cover block"
                      />
                      {isSelected && (
                        <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#2f8060] text-white grid place-items-center shadow-xs">
                          <Check className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {photoTab === 'url' && (
              <div>
                <label
                  htmlFor="gear-image-url"
                  className="block text-[11.5px] font-semibold text-[#6c7673] mb-1"
                >
                  Alamat URL Gambar (Opsional)
                </label>
                <input
                  id="gear-image-url"
                  type="url"
                  value={imageUrl.startsWith('data:image/') ? '' : imageUrl}
                  onChange={(e) => {
                    setImageUrl(e.target.value);
                    setPhotoError('');
                  }}
                  placeholder="https://contoh.com/foto-jaket.jpg"
                  className="w-full rounded-[10px] border border-[#dde8e3] bg-white px-3 py-2 text-[12.5px] outline-none focus:border-[#2f8060]"
                />
              </div>
            )}

            {photoError && (
              <div
                role="alert"
                className="rounded-lg bg-[#fef2f2] border border-[#fecaca] px-2.5 py-1.5 text-[11.5px] font-medium text-[#b91c1c]"
              >
                {photoError}
              </div>
            )}
          </div>

          <div className="pt-2 flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 px-4 rounded-[10px] border border-[#dde8e3] bg-white font-bold text-[#12261d] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isProcessingPhoto || isSaving}
              className="flex-1 py-2.5 px-4 rounded-[10px] font-bold text-white cursor-pointer hover:brightness-95 disabled:opacity-60"
              style={{ background: 'linear-gradient(135deg, #2a7a5a, #44a585)' }}
            >
              {isProcessingPhoto ? 'Memproses Foto...' : isSaving ? 'Menyimpan...' : 'Simpan Alat'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* 4. RETURN SETTLEMENT MODAL (ENFORCED QR VERIFICATION) */
interface ReturnSettlementModalProps {
  transaction: RentalTransaction | null;
  initialVerifiedQr?: string;
  onClose: () => void;
  onConfirmReturn: (payload: {
    txId: string;
    actualReturnDate: string;
    condition: ReturnCondition;
    lateDays: number;
    lateFine: number;
    damageCost: number;
    totalSettlementPaid: number;
    notes: string;
  }) => void;
}

export const ReturnSettlementModal: React.FC<ReturnSettlementModalProps> = ({
  transaction,
  initialVerifiedQr,
  onClose,
  onConfirmReturn,
}) => {
  const [actualReturnDate, setActualReturnDate] = useState(getTodayIso());
  const [damageCost, setDamageCost] = useState(0);
  const [conditionOverride, setConditionOverride] = useState<ReturnCondition | undefined>(
    undefined
  );
  const [notes, setNotes] = useState('');
  const [verifiedIds, setVerifiedIds] = useState<number[]>([]);
  const [exceptionIds, setExceptionIds] = useState<number[]>([]);
  const [qrInput, setQrInput] = useState('');
  const [qrFeedback, setQrFeedback] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);

  useEffect(() => {
    if (transaction) {
      setActualReturnDate(getTodayIso());
      setDamageCost(0);
      setConditionOverride(undefined);
      setNotes('');
      setQrInput('');
      // Consumables (e.g. Gas Isi Ulang) are used up, so auto-mark as consumed exception
      const flatConsumables = transaction.lines.filter((l) => l.isFlat).map((l) => l.itemId);
      setExceptionIds(flatConsumables);

      if (initialVerifiedQr) {
        const code = parseQrScanPayload(initialVerifiedQr);
        const matched = transaction.lines.filter((l) => l.qrCode.toUpperCase() === code);
        setVerifiedIds(matched.map((l) => l.itemId));
        setQrFeedback(
          matched.length > 0
            ? `Unit ${code} (${matched[0].name}) terverifikasi QR kembali.`
            : ''
        );
      } else {
        setVerifiedIds([]);
        setQrFeedback('');
      }
    }
  }, [transaction, initialVerifiedQr]);

  const settlement = useMemo(() => {
    if (!transaction) return null;
    return calculateReturnSettlement(
      transaction,
      actualReturnDate,
      damageCost,
      conditionOverride
    );
  }, [transaction, actualReturnDate, damageCost, conditionOverride]);

  if (!transaction || !settlement) return null;

  const allItemsChecked = transaction.lines.every(
    (l) => verifiedIds.includes(l.itemId) || exceptionIds.includes(l.itemId)
  );
  const checkedCount = transaction.lines.filter(
    (l) => verifiedIds.includes(l.itemId) || exceptionIds.includes(l.itemId)
  ).length;

  const verifyReturnedQr = (rawCode: string) => {
    const code = parseQrScanPayload(rawCode);
    if (!code) return;
    const matched = transaction.lines.find((l) => l.qrCode.toUpperCase() === code);
    if (!matched) {
      setQrFeedback(`Kode QR "${code}" tidak termasuk dalam nota ${transaction.id}.`);
      return;
    }
    setVerifiedIds((prev) =>
      prev.includes(matched.itemId) ? prev : [...prev, matched.itemId]
    );
    setExceptionIds((prev) => prev.filter((id) => id !== matched.itemId));
    setQrFeedback(`Unit ${matched.qrCode} (${matched.name}) terverifikasi QR kembali ✓.`);
    setQrInput('');
  };

  const toggleStickerException = (itemId: number) => {
    setExceptionIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!allItemsChecked) return;

    const qrCount = verifiedIds.length;
    const excCount = exceptionIds.filter(
      (id) => !transaction.lines.find((l) => l.itemId === id)?.isFlat
    ).length;
    const verifiedSummary =
      excCount > 0
        ? `${qrCount} alat scan QR, ${excCount} alat stiker rusak/hilang`
        : `Semua alat kembali terverifikasi scan QR`;

    const finalNotes = notes.trim()
      ? `${notes.trim()} (${verifiedSummary})`
      : verifiedSummary;

    onConfirmReturn({
      txId: transaction.id,
      actualReturnDate,
      condition: settlement.suggestedCondition,
      lateDays: settlement.lateDays,
      lateFine: settlement.lateFine,
      damageCost: settlement.damageCost,
      totalSettlementPaid: settlement.totalDue,
      notes: finalNotes,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0b2317]/60 grid place-items-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Proses Pengembalian Alat"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[520px] bg-white rounded-[16px] p-5 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="m-0 text-[18px] font-extrabold text-[#12261d]">
              Proses Pengembalian · {transaction.id}
            </h3>
            <p className="m-0 text-[12.5px] text-[#6c7673]">
              {transaction.customerName} · Jaminan {transaction.identityType} Terverifikasi
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal pengembalian"
            className="p-1.5 rounded-lg hover:bg-[#f4f8f6] text-[#6c7673] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="p-3 rounded-[12px] bg-[#f4f8f6] border border-[#7ecfb8] text-[12.5px]">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="font-bold text-[#12261d]">
                Wajib Scan QR Kelengkapan Alat Kembali:
              </span>
              <span className="px-2 py-0.5 rounded-md bg-[#e4f3ed] text-[#0e4a38] font-mono-num font-bold text-[11.5px]">
                {checkedCount}/{transaction.lines.length} Terverifikasi
              </span>
            </div>

            {/* Inline QR scan bar */}
            <div className="flex gap-1.5 mb-2.5">
              <input
                type="text"
                placeholder="Scan / ketik QR unit kembali (mis. PO-TND-001)..."
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    verifyReturnedQr(qrInput);
                  }
                }}
                aria-label="Scan atau ketik kode QR alat yang dikembalikan"
                className="flex-1 rounded-[8px] border border-[#dde8e3] bg-white px-2.5 py-1.5 text-[12px] font-mono-num outline-none focus:border-[#2f8060]"
              />
              <button
                type="button"
                onClick={() => verifyReturnedQr(qrInput)}
                className="px-2.5 py-1.5 rounded-[8px] bg-[#0e4a38] text-white font-bold text-[12px] inline-flex items-center gap-1 hover:brightness-95 cursor-pointer shrink-0"
              >
                <QrCode className="w-3.5 h-3.5" />
                Cek
              </button>
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                aria-label="Buka kamera scan QR pengembalian"
                className="px-2.5 py-1.5 rounded-[8px] border border-[#7ecfb8] bg-white text-[#0e4a38] font-bold text-[12px] inline-flex items-center gap-1 hover:bg-[#e4f3ed] cursor-pointer shrink-0"
              >
                <Camera className="w-3.5 h-3.5" />
                Kamera
              </button>
            </div>

            {qrFeedback && (
              <div className="mb-2 text-[11.5px] font-semibold text-[#0e4a38]">{qrFeedback}</div>
            )}

            <div className="space-y-1.5">
              {transaction.lines.map((l) => {
                const isQrDone = verifiedIds.includes(l.itemId);
                const isExc = exceptionIds.includes(l.itemId);
                const verified = isQrDone || isExc;

                return (
                  <div
                    key={l.itemId}
                    className={`flex items-center justify-between gap-2 p-2 rounded-[8px] border transition ${
                      isQrDone
                        ? 'bg-[#e4f3ed] border-[#7ecfb8] text-[#0e4a38]'
                        : isExc
                        ? 'bg-[#fffbeb] border-[#fcd34d] text-[#92400e]'
                        : 'bg-white border-[#dde8e3] text-[#12261d]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold truncate flex items-center gap-1.5">
                        {verified && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                        <span>
                          {l.qty}× {l.name}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono-num opacity-80">
                        {l.qrCode} ·{' '}
                        {isQrDone
                          ? 'Terverifikasi Scan QR'
                          : l.isFlat
                          ? 'Habis Pakai (Terpakai)'
                          : isExc
                          ? 'Pengecualian: Stiker Rusak / Hilang'
                          : 'Menunggu Scan QR'}
                      </div>
                    </div>

                    {!l.isFlat && !isQrDone && (
                      <button
                        type="button"
                        onClick={() => toggleStickerException(l.itemId)}
                        className={`px-2 py-1 rounded text-[11px] font-bold shrink-0 cursor-pointer border ${
                          isExc
                            ? 'bg-white border-[#fcd34d] text-[#92400e]'
                            : 'bg-[#f4f8f6] border-[#dde8e3] text-[#6c7673] hover:text-[#12261d]'
                        }`}
                      >
                        {isExc ? 'Batalkan Pengecualian' : 'Stiker Rusak/Hilang'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="ret-actual-date"
                className="block text-[12px] font-semibold text-[#6c7673] mb-1"
              >
                Tanggal Kembali Aktual
              </label>
              <input
                id="ret-actual-date"
                type="date"
                value={actualReturnDate}
                onChange={(e) => setActualReturnDate(e.target.value)}
                className="w-full rounded-[10px] border border-[#dde8e3] px-3 py-2 text-[13px] outline-none focus:border-[#2f8060]"
              />
            </div>

            <div>
              <label
                htmlFor="ret-condition"
                className="block text-[12px] font-semibold text-[#6c7673] mb-1"
              >
                Kondisi Pengembalian
              </label>
              <select
                id="ret-condition"
                value={settlement.suggestedCondition}
                onChange={(e) => setConditionOverride(e.target.value as ReturnCondition)}
                className="w-full rounded-[10px] border border-[#dde8e3] px-2.5 py-2 text-[13px] outline-none focus:border-[#2f8060]"
              >
                <option value="Baik">Baik &amp; Lengkap</option>
                <option value="Terlambat">Terlambat</option>
                <option value="Rusak/Hilang">Rusak / Hilang</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="ret-damage"
              className="block text-[12px] font-semibold text-[#6c7673] mb-1"
            >
              Biaya Ganti Kerusakan / Kehilangan (Rp)
            </label>
            <input
              id="ret-damage"
              type="number"
              min={0}
              step={5000}
              value={damageCost}
              onChange={(e) => setDamageCost(Math.max(0, Number(e.target.value) || 0))}
              className="w-full rounded-[10px] border border-[#dde8e3] px-3 py-2 text-[13.5px] tabular-nums outline-none focus:border-[#2f8060]"
            />
          </div>

          <div>
            <label
              htmlFor="ret-notes"
              className="block text-[12px] font-semibold text-[#6c7673] mb-1"
            >
              Catatan Petugas
            </label>
            <input
              id="ret-notes"
              type="text"
              placeholder="mis. Frame tenda & pasak lengkap, jaminan KTP dikembalikan"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-[10px] border border-[#dde8e3] px-3 py-2 text-[13px] outline-none focus:border-[#2f8060]"
            />
          </div>

          {/* Settlement Breakdown */}
          <div className="p-3 rounded-[12px] bg-[#e4f3ed] space-y-1 text-[13px] tabular-nums">
            <div className="flex justify-between">
              <span className="text-[#0e4a38]">Sisa Tagihan ({transaction.paymentMethod})</span>
              <span className="font-bold">{formatRupiah(settlement.remainingBalance)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#0e4a38]">
                Denda Telat ({settlement.lateDays} hari × {formatRupiah(settlement.dailyGearRate)})
              </span>
              <span className="font-bold">{formatRupiah(settlement.lateFine)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#0e4a38]">Biaya Kerusakan</span>
              <span className="font-bold">{formatRupiah(settlement.damageCost)}</span>
            </div>
            <div className="flex justify-between text-[16px] font-extrabold text-[#0e4a38] border-t border-[#7ecfb8] pt-1.5 mt-1">
              <span>Total Pelunasan Saat Kembali</span>
              <span>{formatRupiah(settlement.totalDue)}</span>
            </div>
          </div>

          {!allItemsChecked && (
            <div className="p-2.5 rounded-[10px] bg-[#fffbeb] border border-[#fcd34d] text-[#92400e] text-[12px] font-semibold">
              Scan QR seluruh alat yang dikembalikan terlebih dahulu ({checkedCount}/
              {transaction.lines.length}) untuk mengaktifkan tombol selesaikan pengembalian.
            </div>
          )}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 px-4 rounded-[10px] border border-[#dde8e3] bg-white font-bold text-[#12261d] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={!allItemsChecked}
              className={`flex-1 py-2.5 px-4 rounded-[10px] font-bold text-white transition ${
                allItemsChecked
                  ? 'cursor-pointer hover:brightness-95'
                  : 'bg-[#9ca3af] cursor-not-allowed opacity-75'
              }`}
              style={
                allItemsChecked
                  ? { background: 'linear-gradient(135deg, #2a7a5a, #44a585)' }
                  : undefined
              }
            >
              Selesaikan Pengembalian
            </button>
          </div>
        </form>
      </div>

      <QrScannerModal
        isOpen={scannerOpen}
        title="Scan QR Verifikasi Pengembalian"
        subtitle={`Pindai stiker QR alat milik nota ${transaction.id} untuk menandai alat sudah kembali.`}
        onDetected={verifyReturnedQr}
        onClose={() => setScannerOpen(false)}
      />
    </div>
  );
};

/* 5. BOOKING PICKUP QR VERIFICATION MODAL */
interface PickupVerificationModalProps {
  transaction: RentalTransaction | null;
  initialVerifiedQr?: string;
  onClose: () => void;
  onConfirmPickup: (txId: string) => void;
}

export const PickupVerificationModal: React.FC<PickupVerificationModalProps> = ({
  transaction,
  initialVerifiedQr,
  onClose,
  onConfirmPickup,
}) => {
  const [verifiedIds, setVerifiedIds] = useState<number[]>([]);
  const [qrInput, setQrInput] = useState('');
  const [qrFeedback, setQrFeedback] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);

  useEffect(() => {
    if (!transaction) return;
    setQrInput('');
    if (initialVerifiedQr) {
      const code = parseQrScanPayload(initialVerifiedQr);
      const matched = transaction.lines.filter((l) => l.qrCode.toUpperCase() === code);
      setVerifiedIds(matched.map((l) => l.itemId));
      setQrFeedback(
        matched.length > 0 ? `Unit ${code} (${matched[0].name}) siap diserahterimakan.` : ''
      );
    } else {
      setVerifiedIds([]);
      setQrFeedback('');
    }
  }, [transaction, initialVerifiedQr]);

  if (!transaction) return null;

  const allVerified = transaction.lines.every((l) => verifiedIds.includes(l.itemId));

  const verifyPickupQr = (rawCode: string) => {
    const code = parseQrScanPayload(rawCode);
    if (!code) return;
    const matched = transaction.lines.find((l) => l.qrCode.toUpperCase() === code);
    if (!matched) {
      setQrFeedback(`Kode QR "${code}" tidak ada dalam daftar booking ${transaction.id}.`);
      return;
    }
    setVerifiedIds((prev) =>
      prev.includes(matched.itemId) ? prev : [...prev, matched.itemId]
    );
    setQrFeedback(`Unit ${matched.qrCode} (${matched.name}) terverifikasi QR serah terima ✓.`);
    setQrInput('');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0b2317]/60 grid place-items-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Serah Terima Booking Scan QR"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[480px] bg-white rounded-[16px] p-5 shadow-2xl max-h-[90vh] overflow-y-auto space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="m-0 text-[18px] font-extrabold text-[#12261d]">
              Serah Terima Booking · {transaction.id}
            </h3>
            <p className="m-0 text-[12.5px] text-[#6c7673]">
              {transaction.customerName} · {transaction.startDate} → {transaction.endDate}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal serah terima"
            className="p-1.5 rounded-lg hover:bg-[#f4f8f6] text-[#6c7673] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 rounded-[12px] bg-[#f4f8f6] border border-[#7ecfb8] text-[12.5px]">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="font-bold text-[#12261d]">Wajib Scan QR Alat Sebelum Dibawa:</span>
            <span className="px-2 py-0.5 rounded-md bg-[#e4f3ed] text-[#0e4a38] font-mono-num font-bold text-[11.5px]">
              {verifiedIds.length}/{transaction.lines.length} Terverifikasi
            </span>
          </div>

          <div className="flex gap-1.5 mb-2.5">
            <input
              type="text"
              placeholder="Ketik / scan QR unit keluar (mis. PO-TND-001)..."
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  verifyPickupQr(qrInput);
                }
              }}
              className="flex-1 rounded-[8px] border border-[#dde8e3] bg-white px-2.5 py-1.5 text-[12px] font-mono-num outline-none focus:border-[#2f8060]"
            />
            <button
              type="button"
              onClick={() => verifyPickupQr(qrInput)}
              className="px-2.5 py-1.5 rounded-[8px] bg-[#0e4a38] text-white font-bold text-[12px] inline-flex items-center gap-1 hover:brightness-95 cursor-pointer shrink-0"
            >
              <QrCode className="w-3.5 h-3.5" />
              Cek
            </button>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="px-2.5 py-1.5 rounded-[8px] border border-[#7ecfb8] bg-white text-[#0e4a38] font-bold text-[12px] inline-flex items-center gap-1 hover:bg-[#e4f3ed] cursor-pointer shrink-0"
            >
              <Camera className="w-3.5 h-3.5" />
              Kamera
            </button>
          </div>

          {qrFeedback && (
            <div className="mb-2 text-[11.5px] font-semibold text-[#0e4a38]">{qrFeedback}</div>
          )}

          <div className="space-y-1.5">
            {transaction.lines.map((l) => {
              const checked = verifiedIds.includes(l.itemId);
              return (
                <div
                  key={l.itemId}
                  className={`flex items-center justify-between gap-2 p-2 rounded-[8px] border ${
                    checked
                      ? 'bg-[#e4f3ed] border-[#7ecfb8] text-[#0e4a38]'
                      : 'bg-white border-[#dde8e3] text-[#12261d]'
                  }`}
                >
                  <span className="font-semibold truncate flex items-center gap-1.5">
                    {checked && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                    {l.qty}× {l.name}
                  </span>
                  <span className="font-mono-num text-[11px] shrink-0">{l.qrCode}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 px-4 rounded-[10px] border border-[#dde8e3] bg-white font-bold text-[#12261d] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={!allVerified}
            onClick={() => {
              onConfirmPickup(transaction.id);
              onClose();
            }}
            className={`flex-1 py-2.5 px-4 rounded-[10px] font-bold text-white transition ${
              allVerified
                ? 'cursor-pointer hover:brightness-95'
                : 'bg-[#9ca3af] cursor-not-allowed opacity-75'
            }`}
            style={
              allVerified
                ? { background: 'linear-gradient(135deg, #2a7a5a, #44a585)' }
                : undefined
            }
          >
            Serah Terima &amp; Mulai Sewa
          </button>
        </div>
      </div>

      <QrScannerModal
        isOpen={scannerOpen}
        title="Scan QR Serah Terima Booking"
        subtitle={`Pindai seluruh stiker QR alat untuk nota ${transaction.id}.`}
        onDetected={verifyPickupQr}
        onClose={() => setScannerOpen(false)}
      />
    </div>
  );
};
