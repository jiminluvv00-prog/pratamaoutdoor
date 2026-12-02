export interface ImageValidationResult {
  ok: boolean;
  error?: string;
}

export const MAX_IMAGE_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB before compression

const ALLOWED_IMAGE_EXTENSIONS = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i;

export function validateImageFile(
  file: { type: string; size: number; name?: string },
  maxBytes: number = MAX_IMAGE_UPLOAD_BYTES
): ImageValidationResult {
  if (!file || file.size <= 0) {
    return { ok: false, error: 'File foto kosong atau tidak terbaca.' };
  }

  const mime = (file.type || '').toLowerCase().trim();
  const isSvg = mime === 'image/svg+xml' || /\.svg$/i.test(file.name || '');
  if (isSvg) {
    return { ok: false, error: 'Gunakan foto JPG, PNG, atau WebP (bukan SVG).' };
  }

  const hasValidMime = mime.startsWith('image/');
  const hasValidExt = Boolean(file.name && ALLOWED_IMAGE_EXTENSIONS.test(file.name));

  if (!hasValidMime && !hasValidExt) {
    return {
      ok: false,
      error: 'Format file tidak didukung. Pilih foto JPG, PNG, atau WebP.',
    };
  }

  if (file.size > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    return {
      ok: false,
      error: `Ukuran foto terlalu besar (maksimal ${maxMb} MB).`,
    };
  }

  return { ok: true };
}

export function computeScaledDimensions(
  width: number,
  height: number,
  maxDimension = 640
): { width: number; height: number } {
  if (width <= 0 || height <= 0 || maxDimension <= 0) {
    return { width: 1, height: 1 };
  }

  if (width <= maxDimension && height <= maxDimension) {
    return { width: Math.round(width), height: Math.round(height) };
  }

  const ratio = width >= height ? maxDimension / width : maxDimension / height;
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
}

export async function compressImageFileToDataUrl(
  file: File,
  options?: { maxDimension?: number; quality?: number }
): Promise<string> {
  const validation = validateImageFile(file);
  if (!validation.ok) {
    throw new Error(validation.error || 'Foto tidak valid.');
  }

  const maxDimension = options?.maxDimension ?? 640;
  const quality = options?.quality ?? 0.78;

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca file foto.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file foto.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () =>
      reject(new Error('Foto tidak dapat diproses. Coba pilih file JPG atau PNG lain.'));
    image.src = dataUrl;
  });

  const target = computeScaledDimensions(
    img.naturalWidth || img.width,
    img.naturalHeight || img.height,
    maxDimension
  );

  const canvas = document.createElement('canvas');
  canvas.width = target.width;
  canvas.height = target.height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return dataUrl;
  }

  // White backdrop prevents transparent PNGs from turning black when saved as JPEG
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, target.width, target.height);
  ctx.drawImage(img, 0, 0, target.width, target.height);

  return canvas.toDataURL('image/jpeg', quality);
}
