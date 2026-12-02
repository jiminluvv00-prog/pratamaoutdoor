import React, { useMemo, useState } from 'react';
import { Camera, CheckCircle2, Lock, QrCode, ShoppingBag } from 'lucide-react';
import {
  CartMap,
  CheckoutFlowMode,
  GearItem,
  IdentityType,
  PaymentMethod,
  RentalTransaction,
} from '../types/erp';
import {
  areAllLinesQrVerified,
  calculateAvailableStockForRange,
  calculateCartTotals,
  formatRupiah,
  parseQrScanPayload,
} from '../utils/rentalLogic';
import { GearImage } from './GearImage';
import { QrScannerModal } from './QrScannerModal';

interface PosCashierViewProps {
  items: GearItem[];
  transactions: RentalTransaction[];
  cart: CartMap;
  verifiedItemIds: number[];
  startDate: string;
  endDate: string;
  days: number;
  onAddToCart: (itemId: number, markQrVerified?: boolean) => boolean;
  onMarkItemQrVerified: (itemId: number) => void;
  onChangeCartQty: (itemId: number, delta: number) => void;
  onClearCart: () => void;
  onCheckout: (payload: {
    customerName: string;
    customerWa: string;
    identityType: IdentityType;
    paymentMethod: PaymentMethod;
    checkoutMode: CheckoutFlowMode;
    qrVerified: boolean;
  }) => Promise<boolean> | boolean;
}

export const PosCashierView: React.FC<PosCashierViewProps> = ({
  items,
  transactions,
  cart,
  verifiedItemIds,
  startDate,
  endDate,
  days,
  onAddToCart,
  onMarkItemQrVerified,
  onChangeCartQty,
  onClearCart,
  onCheckout,
}) => {
  const [customerName, setCustomerName] = useState('');
  const [customerWa, setCustomerWa] = useState('');
  const [identityType, setIdentityType] = useState<IdentityType>('KTP');
  const [identityNumber, setIdentityNumber] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('DP 50%');
  const [checkoutMode, setCheckoutMode] = useState<CheckoutFlowMode>('pickup_now');
  const [qrInput, setQrInput] = useState('');
  const [qrStatusMsg, setQrStatusMsg] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const totals = useMemo(
    () => calculateCartTotals(cart, items, days, paymentMethod),
    [cart, items, days, paymentMethod]
  );

  const allCartQrVerified = useMemo(
    () => areAllLinesQrVerified(totals.lines, verifiedItemIds),
    [totals.lines, verifiedItemIds]
  );

  const verifiedCartLineCount = useMemo(
    () => totals.lines.filter((l) => verifiedItemIds.includes(l.itemId)).length,
    [totals.lines, verifiedItemIds]
  );

  const canSubmitPickup =
    checkoutMode === 'booking_later' || (totals.lines.length > 0 && allCartQrVerified);

  const verifyQrCode = (rawValue: string) => {
    const code = parseQrScanPayload(rawValue);
    if (!code) return;
    const matched = items.find((it) => it.qrCode.toUpperCase() === code && it.isActive !== false);
    if (!matched) {
      setQrStatusMsg(`Kode QR "${code}" tidak ditemukan di katalog aktif.`);
      return;
    }

    const alreadyInCart = (cart[matched.id] || 0) > 0;
    const alreadyVerified = verifiedItemIds.includes(matched.id);

    if (alreadyInCart && !alreadyVerified) {
      onMarkItemQrVerified(matched.id);
      setQrStatusMsg(`Unit ${matched.qrCode} (${matched.name}) di keranjang terverifikasi QR ✓.`);
      setQrInput('');
      return;
    }

    const added = onAddToCart(matched.id, true);
    if (!added) {
      setQrStatusMsg(
        `Unit ${matched.qrCode} (${matched.name}) sedang habis atau dalam perawatan pada tanggal ini.`
      );
      return;
    }
    setQrStatusMsg(`Unit ${matched.qrCode} (${matched.name}) terverifikasi QR & masuk keranjang.`);
    setQrInput('');
  };

  const handleQrScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    verifyQrCode(qrInput);
  };

  const handleProcessCheckout = async () => {
    if (submitting) return;
    if (totals.lines.length === 0) {
      setFormError('Pilih minimal 1 alat ke keranjang sebelum memproses transaksi.');
      return;
    }
    if (checkoutMode === 'pickup_now' && !allCartQrVerified) {
      setFormError(
        `Wajib scan/verifikasi QR seluruh alat di keranjang (${verifiedCartLineCount}/${totals.lines.length}) untuk Serah Terima Langsung, atau pilih mode Booking (Ambil Nanti).`
      );
      return;
    }
    if (!customerName.trim()) {
      setFormError('Isi nama lengkap penyewa terlebih dahulu.');
      return;
    }
    const waDigits = customerWa.replace(/\D/g, '');
    if (waDigits.length < 8) {
      setFormError('Isi nomor WhatsApp penyewa yang valid (minimal 8 digit) untuk nota digital.');
      return;
    }
    if (identityNumber.trim().length < 5) {
      setFormError(`Isi nomor ${identityType} yang valid sebagai jaminan sewa resmi.`);
      return;
    }
    setFormError('');
    setSubmitting(true);

    try {
      const ok = await onCheckout({
        customerName: customerName.trim(),
        customerWa: customerWa.trim(),
        identityType,
        paymentMethod,
        checkoutMode,
        qrVerified: checkoutMode === 'pickup_now' ? allCartQrVerified : false,
      });

      if (ok) {
        setCustomerName('');
        setCustomerWa('');
        setIdentityNumber('');
        setQrStatusMsg('');
        setCheckoutMode('pickup_now');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section aria-label="Kasir POS Persewaan">
      <div className="grid grid-cols-1 lg:grid-cols-[1.1fr_0.9fr] gap-4 items-start">
        {/* Left Card: Customer Input + QR Scan + Gear Picker */}
        <div className="bg-white border border-[#dde8e3] rounded-[14px] p-[18px] shadow-xs">
          <h2 className="m-0 text-[19px] font-extrabold text-[#12261d]">Kasir POS</h2>
          <p className="text-[#6c7673] mt-1 mb-4">
            Input data penyewa &amp; jaminan identitas, lalu scan QR alat atau pilih untuk booking.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
            <div>
              <label
                htmlFor="pos-customer-name"
                className="block text-[12px] font-semibold text-[#6c7673] mb-1.5"
              >
                Nama Lengkap Penyewa
              </label>
              <input
                id="pos-customer-name"
                type="text"
                placeholder="mis. Kevin Mamahit"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full rounded-[10px] border border-[#dde8e3] bg-white px-3 py-2.5 text-[14px] outline-none focus:border-[#2f8060] focus:ring-3 focus:ring-[#e4f3ed]"
              />
            </div>

            <div>
              <label
                htmlFor="pos-customer-wa"
                className="block text-[12px] font-semibold text-[#6c7673] mb-1.5"
              >
                No. WhatsApp
              </label>
              <input
                id="pos-customer-wa"
                type="tel"
                placeholder="mis. 082188962084"
                value={customerWa}
                onChange={(e) => setCustomerWa(e.target.value)}
                className="w-full rounded-[10px] border border-[#dde8e3] bg-white px-3 py-2.5 text-[14px] outline-none focus:border-[#2f8060] focus:ring-3 focus:ring-[#e4f3ed]"
              />
            </div>

            <div>
              <label
                htmlFor="pos-identity-type"
                className="block text-[12px] font-semibold text-[#6c7673] mb-1.5"
              >
                Jenis Jaminan Identitas
              </label>
              <select
                id="pos-identity-type"
                value={identityType}
                onChange={(e) => setIdentityType(e.target.value as IdentityType)}
                className="w-full rounded-[10px] border border-[#dde8e3] bg-white px-3 py-2.5 text-[14px] outline-none focus:border-[#2f8060] focus:ring-3 focus:ring-[#e4f3ed]"
              >
                <option value="KTP">KTP (Wajib Asli)</option>
                <option value="SIM">SIM A / C</option>
                <option value="KTM">KTM Mahasiswa</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="pos-identity-number"
                className="block text-[12px] font-semibold text-[#6c7673] mb-1.5"
              >
                Verifikasi Nomor {identityType} (Sementara)
              </label>
              <input
                id="pos-identity-number"
                type="password"
                autoComplete="off"
                placeholder="Cek fisik lalu ketik (otomatis terhapus)"
                value={identityNumber}
                onChange={(e) => setIdentityNumber(e.target.value)}
                className="w-full rounded-[10px] border border-[#dde8e3] bg-white px-3 py-2.5 text-[14px] font-mono-num outline-none focus:border-[#2f8060] focus:ring-3 focus:ring-[#e4f3ed]"
              />
            </div>
          </div>

          <div className="mb-3 px-3 py-2 rounded-[10px] bg-[#f4f8f6] border border-[#dde8e3] text-[12px] text-[#0e4a38] flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>
              Demi privasi penyewa, nomor {identityType} hanya diverifikasi saat transaksi di
              kasir dan <strong>otomatis terhapus setelah pemesanan disimpan</strong>.
            </span>
          </div>

          {/* QR Unit Quick Scan / Verification */}
          <form
            onSubmit={handleQrScanSubmit}
            className="mb-4 p-3 rounded-[12px] bg-[#f4f8f6] border border-[#7ecfb8]"
          >
            <label
              htmlFor="pos-qr-scan"
              className="block text-[12px] font-bold text-[#0e4a38] mb-1.5"
            >
              Scan QR Serah Terima Unit (contoh: PO-TND-001)
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                id="pos-qr-scan"
                type="text"
                placeholder="Ketik / scan kode QR unit..."
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                className="flex-1 min-w-[160px] rounded-[10px] border border-[#dde8e3] bg-white px-3 py-2 text-[13px] font-mono-num outline-none focus:border-[#2f8060]"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-[10px] bg-[#0e4a38] text-white font-bold text-[12.5px] inline-flex items-center gap-1.5 hover:brightness-95 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <QrCode className="w-4 h-4" />
                Verifikasi QR
              </button>
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="px-3.5 py-2 rounded-[10px] border border-[#7ecfb8] bg-white text-[#0e4a38] font-bold text-[12.5px] inline-flex items-center gap-1.5 hover:bg-[#e4f3ed] transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Camera className="w-4 h-4" />
                Kamera / Upload QR
              </button>
            </div>
            {qrStatusMsg && (
              <p className="text-[12px] text-[#0e4a38] font-semibold mt-1.5 mb-0">{qrStatusMsg}</p>
            )}
          </form>

          {/* Picker List */}
          <div className="text-[12px] font-semibold text-[#6c7673] mb-2">
            Pilih Alat (Stok untuk {startDate} s/d {endDate})
          </div>
          <div className="space-y-2 max-h-[400px] overflow-y-auto pr-1">
            {items.map((item) => {
              const available = calculateAvailableStockForRange(
                item,
                startDate,
                endDate,
                transactions,
                cart
              );
              const inCart = cart[item.id] || 0;
              const disabled = available <= 0 || item.condition !== 'Baik';

              return (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-2.5 px-2.5 py-2 border border-[#dde8e3] rounded-[12px] ${
                    disabled && inCart === 0 ? 'opacity-50' : ''
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <GearImage
                      src={item.imageUrl}
                      alt={item.name}
                      className="w-[42px] h-[42px] rounded-[9px] object-cover shrink-0 bg-[#082917]"
                    />
                    <div className="min-w-0">
                      <div className="font-bold text-[13px] text-[#12261d] truncate">
                        {item.name}
                      </div>
                      <div className="text-[12px] text-[#6c7673] tabular-nums">
                        <span className="font-mono-num">{item.qrCode}</span> ·{' '}
                        {formatRupiah(item.price)}/{item.unit === 'pcs' ? 'isi' : item.unit} · sisa{' '}
                        {available}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onAddToCart(item.id, false)}
                    className={`px-3 py-1.5 rounded-[10px] text-[12.5px] font-bold transition whitespace-nowrap shrink-0 ${
                      disabled
                        ? 'bg-[#dde8e3] text-[#6c7673] cursor-not-allowed'
                        : 'bg-[#e4f3ed] text-[#0e4a38] hover:bg-[#d2ece1] cursor-pointer'
                    }`}
                  >
                    Tambah
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Card: Interactive Cart & Payment Summary */}
        <div className="bg-white border border-[#dde8e3] rounded-[14px] p-[18px] shadow-xs lg:sticky lg:top-[68px]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="m-0 text-[19px] font-extrabold text-[#12261d]">Keranjang</h2>
            <div className="flex items-center gap-2">
              {totals.totalUnits > 0 && (
                <button
                  type="button"
                  onClick={onClearCart}
                  className="text-[12px] font-semibold text-[#b91c1c] hover:underline cursor-pointer"
                >
                  Kosongkan
                </button>
              )}
              <span className="text-[12px] font-mono-num text-[#6c7673]">
                {totals.totalUnits} unit
              </span>
            </div>
          </div>
          <p className="text-[#6c7673] mt-1 mb-3.5 tabular-nums">
            Durasi sewa: {days} hari / malam ({startDate} → {endDate})
          </p>

          {totals.lines.length === 0 ? (
            <div className="py-7 text-center text-[#6c7673] flex flex-col items-center gap-2">
              <ShoppingBag className="w-7 h-7 opacity-40" />
              <span>Keranjang masih kosong</span>
            </div>
          ) : (
            <div className="space-y-2 mb-3">
              {totals.lines.map((line) => {
                const itemObj = items.find((it) => it.id === line.itemId);
                const isQrVerified = verifiedItemIds.includes(line.itemId);
                return (
                  <div
                    key={line.itemId}
                    className={`flex items-center justify-between gap-2 px-2.5 py-2 border rounded-[12px] ${
                      checkoutMode === 'pickup_now' && !isQrVerified
                        ? 'border-[#fcd34d] bg-[#fffbeb]/60'
                        : 'border-[#dde8e3]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <GearImage
                        src={itemObj?.imageUrl || ''}
                        alt={line.name}
                        className="w-[42px] h-[42px] rounded-[9px] object-cover shrink-0 bg-[#082917]"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-[13px] text-[#12261d] truncate">
                          {line.name}
                        </div>
                        <div className="text-[11.5px] text-[#6c7673] tabular-nums">
                          {line.qty} × {formatRupiah(line.unitPrice)}
                          {line.isFlat ? '' : ` × ${days} hari`} = {formatRupiah(line.lineTotal)}
                        </div>
                        {checkoutMode === 'pickup_now' && (
                          <div className="mt-1 flex items-center gap-1.5">
                            {isQrVerified ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0e4a38]">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                QR Terverifikasi ({line.qrCode})
                              </span>
                            ) : (
                              <>
                                <span className="text-[11px] font-bold text-[#92400e]">
                                  Belum Scan QR ({line.qrCode})
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setScannerOpen(true)}
                                  className="px-1.5 py-0.5 rounded bg-[#0e4a38] text-white text-[10.5px] font-bold cursor-pointer hover:brightness-95"
                                >
                                  Scan
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        aria-label={`Kurangi ${line.name}`}
                        onClick={() => onChangeCartQty(line.itemId, -1)}
                        className="w-7 h-7 rounded-[8px] border border-[#dde8e3] bg-white font-extrabold text-[#12261d] hover:bg-[#f4f8f6] cursor-pointer"
                      >
                        −
                      </button>
                      <span className="font-bold text-[13px] tabular-nums w-4 text-center">
                        {line.qty}
                      </span>
                      <button
                        type="button"
                        aria-label={`Tambah ${line.name}`}
                        onClick={() => onChangeCartQty(line.itemId, 1)}
                        className="w-7 h-7 rounded-[8px] border border-[#dde8e3] bg-white font-extrabold text-[#12261d] hover:bg-[#f4f8f6] cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Summary Calculations */}
          <div className="border-t border-dashed border-[#dde8e3] pt-3 mt-2 space-y-1.5 text-[14px] tabular-nums">
            <div className="flex justify-between">
              <span className="text-[#6c7673]">Subtotal</span>
              <span className="font-semibold">{formatRupiah(totals.subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6c7673]">Diskon 10% (&gt; Rp 100.000)</span>
              <span className="font-semibold text-[#0e4a38]">
                − {formatRupiah(totals.discount)}
              </span>
            </div>
            <div className="flex justify-between text-[18px] font-extrabold text-[#0e4a38] border-t border-[#dde8e3] pt-2.5 mt-1.5">
              <span>Total</span>
              <span>{formatRupiah(totals.total)}</span>
            </div>
          </div>

          {/* Promo Progress Banner */}
          <div
            className={`mt-3 px-3 py-2 rounded-[10px] text-[12px] font-semibold tabular-nums ${
              totals.discount > 0
                ? 'bg-[#e4f3ed] text-[#0e4a38]'
                : 'bg-[#f4f8f6] text-[#6c7673]'
            }`}
          >
            {totals.discount > 0
              ? 'Promo aktif: diskon 10% untuk sewa di atas Rp 100.000'
              : `Tambah ${formatRupiah(totals.amountNeededForDiscount)} lagi untuk diskon 10%`}
          </div>

          {/* Transaction Mode: Serah Terima Langsung (Wajib QR) vs Booking (Ambil Nanti) */}
          <div className="mt-3.5">
            <div className="text-[12px] font-semibold text-[#6c7673] mb-1.5">
              Jenis Transaksi
            </div>
            <div className="grid grid-cols-2 gap-2 p-1 bg-[#f4f8f6] rounded-[10px] border border-[#dde8e3]">
              <button
                type="button"
                onClick={() => setCheckoutMode('pickup_now')}
                className={`py-2 px-2.5 rounded-[8px] text-[12px] font-bold transition cursor-pointer ${
                  checkoutMode === 'pickup_now'
                    ? 'bg-white text-[#0e4a38] shadow-xs'
                    : 'text-[#6c7673] hover:text-[#12261d]'
                }`}
              >
                Ambil Sekarang (Wajib QR)
              </button>
              <button
                type="button"
                onClick={() => setCheckoutMode('booking_later')}
                className={`py-2 px-2.5 rounded-[8px] text-[12px] font-bold transition cursor-pointer ${
                  checkoutMode === 'booking_later'
                    ? 'bg-white text-[#0e4a38] shadow-xs'
                    : 'text-[#6c7673] hover:text-[#12261d]'
                }`}
              >
                Booking (Ambil Nanti)
              </button>
            </div>
          </div>

          {/* Payment Option: Lunas vs DP 50% */}
          <div className="mt-3">
            <div className="text-[12px] font-semibold text-[#6c7673] mb-1.5">
              Skema Pembayaran
            </div>
            <div className="grid grid-cols-2 gap-2 p-1 bg-[#f4f8f6] rounded-[10px] border border-[#dde8e3]">
              <button
                type="button"
                onClick={() => setPaymentMethod('DP 50%')}
                className={`py-2 px-3 rounded-[8px] text-[12.5px] font-bold transition cursor-pointer whitespace-nowrap ${
                  paymentMethod === 'DP 50%'
                    ? 'bg-white text-[#0e4a38] shadow-xs'
                    : 'text-[#6c7673] hover:text-[#12261d]'
                }`}
              >
                DP 50%
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('Lunas')}
                className={`py-2 px-3 rounded-[8px] text-[12.5px] font-bold transition cursor-pointer whitespace-nowrap ${
                  paymentMethod === 'Lunas'
                    ? 'bg-white text-[#0e4a38] shadow-xs'
                    : 'text-[#6c7673] hover:text-[#12261d]'
                }`}
              >
                Lunas di Awal
              </button>
            </div>

            {totals.total > 0 && (
              <div className="mt-2.5 p-2.5 rounded-[10px] bg-[#f4f8f6] text-[12.5px] space-y-1 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-[#6c7673]">Dibayar Sekarang ({paymentMethod})</span>
                  <span className="font-bold text-[#0e4a38]">
                    {formatRupiah(totals.amountPaid)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6c7673]">Sisa Pelunasan Saat Kembali</span>
                  <span className="font-bold text-[#12261d]">
                    {formatRupiah(totals.remainingBalance)}
                  </span>
                </div>
              </div>
            )}
          </div>

          {checkoutMode === 'pickup_now' && totals.lines.length > 0 && !allCartQrVerified && (
            <div className="mt-3 p-2.5 rounded-[10px] bg-[#fffbeb] border border-[#fcd34d] text-[#92400e] text-[12px] font-semibold">
              Wajib scan QR seluruh alat sebelum serah terima ({verifiedCartLineCount}/
              {totals.lines.length} terverifikasi). Scan stiker QR unit atau pilih Booking (Ambil
              Nanti).
            </div>
          )}

          {formError && (
            <div
              role="alert"
              className="mt-3 p-2.5 rounded-[10px] bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-[12.5px] font-semibold"
            >
              {formError}
            </div>
          )}

          <button
            type="button"
            disabled={submitting || (totals.lines.length > 0 && !canSubmitPickup)}
            onClick={() => void handleProcessCheckout()}
            className={`w-full mt-4 py-3 px-4 rounded-[10px] font-bold text-white transition ${
              submitting || (totals.lines.length > 0 && !canSubmitPickup)
                ? 'bg-[#9ca3af] cursor-not-allowed opacity-75'
                : 'cursor-pointer hover:brightness-95'
            }`}
            style={
              !(submitting || (totals.lines.length > 0 && !canSubmitPickup))
                ? { background: 'linear-gradient(135deg, #2a7a5a, #44a585)' }
                : undefined
            }
          >
            {submitting
              ? 'Menyimpan Transaksi...'
              : checkoutMode === 'booking_later'
              ? 'Simpan Booking (Kunci Stok)'
              : 'Proses Serah Terima & Terbitkan Nota'}
          </button>
        </div>
      </div>

      <QrScannerModal
        isOpen={scannerOpen}
        title="Scan QR Serah Terima Kasir"
        subtitle="Pindai stiker QR alat (kamera / unggah QR / ketik kode) untuk memverifikasi barang keluar."
        onDetected={verifyQrCode}
        onClose={() => setScannerOpen(false)}
      />
    </section>
  );
};
