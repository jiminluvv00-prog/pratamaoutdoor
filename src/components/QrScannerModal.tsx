import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, QrCode, Upload, X } from 'lucide-react';
import { parseQrScanPayload } from '../utils/rentalLogic';

interface QrScannerModalProps {
  isOpen: boolean;
  title?: string;
  subtitle?: string;
  onDetected: (code: string) => void;
  onClose: () => void;
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  isOpen,
  title = 'Scan QR Code Unit',
  subtitle = 'Arahkan kamera ke stiker QR alat, atau unggah gambar stiker QR.',
  onDetected,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const detectedOnceRef = useRef(false);

  const [cameraError, setCameraError] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [scanError, setScanError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    detectedOnceRef.current = false;
    setCameraError('');
    setScanError('');
    setManualCode('');

    let cancelled = false;

    const stopStream = () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      setCameraActive(false);
    };

    const startCamera = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          'Browser ini belum mendukung akses kamera langsung. Gunakan tombol Unggah Gambar QR atau input manual di bawah.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraActive(true);

        const tick = () => {
          if (cancelled || detectedOnceRef.current) return;
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (video && canvas && video.readyState >= 2 && video.videoWidth > 0) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
                inversionAttempts: 'dontInvert',
              });
              if (decoded && decoded.data) {
                const code = parseQrScanPayload(decoded.data);
                if (code) {
                  detectedOnceRef.current = true;
                  stopStream();
                  onDetected(code);
                  onClose();
                  return;
                }
              }
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      } catch {
        if (!cancelled) {
          setCameraError(
            'Kamera tidak terdeteksi atau izin kamera belum diberikan. Anda tetap bisa unggah gambar QR atau ketik kode di bawah.'
          );
        }
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [isOpen, onDetected, onClose]);

  if (!isOpen) return null;

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setScanError('');

    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setScanError('Gagal membaca gambar QR.');
          return;
        }
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imgData.data, imgData.width, imgData.height);
        if (!decoded || !decoded.data) {
          setScanError('QR Code tidak terbaca dari gambar tersebut. Pastikan gambar jelas.');
          return;
        }
        const code = parseQrScanPayload(decoded.data);
        if (!code) {
          setScanError('Isi QR Code tidak valid.');
          return;
        }
        onDetected(code);
        onClose();
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setScanError('File gambar tidak dapat dibuka.');
    };
    img.src = objectUrl;
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = parseQrScanPayload(manualCode);
    if (!code) return;
    onDetected(code);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0b2317]/65 grid place-items-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[430px] bg-white rounded-[16px] p-5 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <h3 className="m-0 text-[17px] font-extrabold text-[#12261d] flex items-center gap-2">
              <Camera className="w-4 h-4 text-[#0e4a38]" />
              {title}
            </h3>
            <p className="text-[12.5px] text-[#6c7673] mt-0.5 mb-0">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pemindai QR"
            className="p-1.5 rounded-lg hover:bg-[#f4f8f6] text-[#6c7673] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Camera Preview */}
        <div className="relative rounded-[12px] overflow-hidden bg-[#0b2317] border border-[#dde8e3] aspect-[4/3] grid place-items-center mb-3">
          <video
            ref={videoRef}
            muted
            playsInline
            className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
          />
          <canvas ref={canvasRef} className="hidden" />
          {cameraActive ? (
            <div className="pointer-events-none absolute inset-0 grid place-items-center">
              <div className="w-44 h-44 border-2 border-[#7ecfb8] rounded-2xl shadow-[0_0_0_9999px_rgba(11,35,23,0.35)]" />
            </div>
          ) : (
            <div className="p-5 text-center text-[#d5eee5] text-[12.5px] leading-relaxed">
              <QrCode className="w-8 h-8 mx-auto mb-2 text-[#7ecfb8]" />
              {cameraError || 'Menghubungkan ke kamera...'}
            </div>
          )}
        </div>

        {scanError && (
          <div
            role="alert"
            className="mb-3 p-2.5 rounded-[10px] bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-[12px] font-semibold"
          >
            {scanError}
          </div>
        )}

        {/* Upload QR Sticker Image */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleImageUpload}
          className="hidden"
          aria-label="Unggah gambar stiker QR"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="w-full py-2.5 px-3 rounded-[10px] border border-[#7ecfb8] bg-[#e4f3ed] text-[#0e4a38] font-bold text-[13px] inline-flex items-center justify-center gap-2 hover:bg-[#d2ece1] transition cursor-pointer mb-3"
        >
          <Upload className="w-4 h-4" />
          Unggah Gambar / Foto Stiker QR
        </button>

        {/* Manual / Hardware Scanner Fallback */}
        <form onSubmit={handleManualSubmit} className="pt-3 border-t border-[#dde8e3]">
          <label
            htmlFor="qr-modal-manual"
            className="block text-[12px] font-semibold text-[#6c7673] mb-1.5"
          >
            Atau ketik kode QR secara manual (mis. PO-TND-001)
          </label>
          <div className="flex gap-2">
            <input
              id="qr-modal-manual"
              type="text"
              placeholder="PO-TND-001"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              className="flex-1 rounded-[10px] border border-[#dde8e3] px-3 py-2 text-[13px] font-mono-num outline-none focus:border-[#2f8060]"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-[10px] text-white font-bold text-[12.5px] cursor-pointer hover:brightness-95 whitespace-nowrap"
              style={{ background: 'linear-gradient(135deg, #2a7a5a, #44a585)' }}
            >
              Pakai Kode
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
