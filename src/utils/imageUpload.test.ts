import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeScaledDimensions,
  MAX_IMAGE_UPLOAD_BYTES,
  validateImageFile,
} from './imageUpload';

test('validateImageFile accepts valid raster images within size limit', () => {
  assert.deepEqual(
    validateImageFile({ type: 'image/jpeg', size: 250_000, name: 'jaket.jpg' }),
    { ok: true }
  );
  assert.deepEqual(
    validateImageFile({ type: 'image/png', size: 1_200_000, name: 'jaket.png' }),
    { ok: true }
  );
  assert.deepEqual(
    validateImageFile({ type: '', size: 500_000, name: 'photo.webp' }),
    { ok: true }
  );
});

test('validateImageFile rejects invalid formats, SVG, empty, or oversized files', () => {
  const empty = validateImageFile({ type: 'image/png', size: 0, name: 'empty.png' });
  assert.equal(empty.ok, false);

  const svg = validateImageFile({ type: 'image/svg+xml', size: 1024, name: 'icon.svg' });
  assert.equal(svg.ok, false);

  const pdf = validateImageFile({ type: 'application/pdf', size: 2048, name: 'doc.pdf' });
  assert.equal(pdf.ok, false);

  const huge = validateImageFile({
    type: 'image/jpeg',
    size: MAX_IMAGE_UPLOAD_BYTES + 1,
    name: 'huge.jpg',
  });
  assert.equal(huge.ok, false);
});

test('computeScaledDimensions preserves aspect ratio and avoids upscaling', () => {
  assert.deepEqual(computeScaledDimensions(400, 300, 640), { width: 400, height: 300 });
  assert.deepEqual(computeScaledDimensions(1280, 640, 640), { width: 640, height: 320 });
  assert.deepEqual(computeScaledDimensions(900, 1800, 640), { width: 320, height: 640 });
  assert.deepEqual(computeScaledDimensions(0, 0, 640), { width: 1, height: 1 });
});
