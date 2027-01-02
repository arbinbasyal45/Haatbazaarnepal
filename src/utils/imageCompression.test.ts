import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AVATAR_COMPRESSION_PRESET,
  PRODUCT_COMPRESSION_PRESET,
  calculateResizedDimensions,
  formatFileSize,
  isSupportedInputImage,
  replaceExtension,
  shouldKeepOriginalFile,
} from './imageCompression';

test('calculateResizedDimensions preserves aspect ratio and never upscales', () => {
  assert.deepEqual(
    calculateResizedDimensions(4000, 3000, PRODUCT_COMPRESSION_PRESET.maxSide),
    { width: 1280, height: 960 }
  );
  assert.deepEqual(
    calculateResizedDimensions(2000, 4000, AVATAR_COMPRESSION_PRESET.maxSide),
    { width: 256, height: 512 }
  );
  // Smaller images stay untouched
  assert.deepEqual(calculateResizedDimensions(800, 600, 1280), { width: 800, height: 600 });
  assert.deepEqual(calculateResizedDimensions(400, 400, 512), { width: 400, height: 400 });
});

test('isSupportedInputImage accepts jpeg, png, webp, heic, heif and rejects others', () => {
  assert.equal(isSupportedInputImage({ name: 'a.jpg', type: 'image/jpeg' }), true);
  assert.equal(isSupportedInputImage({ name: 'a.png', type: 'image/png' }), true);
  assert.equal(isSupportedInputImage({ name: 'a.webp', type: 'image/webp' }), true);
  assert.equal(isSupportedInputImage({ name: 'IMG_1.HEIC', type: 'image/heic' }), true);
  assert.equal(isSupportedInputImage({ name: 'IMG_2.heif', type: '' }), true);
  assert.equal(isSupportedInputImage({ name: 'anim.gif', type: 'image/gif' }), false);
  assert.equal(isSupportedInputImage({ name: 'notes.pdf', type: 'application/pdf' }), false);
});

test('shouldKeepOriginalFile keeps smaller standard images but never raw HEIC', () => {
  assert.equal(shouldKeepOriginalFile(100_000, 120_000, 'image/jpeg'), true);
  assert.equal(shouldKeepOriginalFile(500_000, 180_000, 'image/png'), false);
  assert.equal(shouldKeepOriginalFile(100_000, 120_000, 'image/heic'), false);
  assert.equal(shouldKeepOriginalFile(100_000, 120_000, 'image/heif'), false);
});

test('formatFileSize and replaceExtension format output cleanly', () => {
  assert.equal(formatFileSize(500), '500 B');
  assert.equal(formatFileSize(248 * 1024), '248 KB');
  assert.equal(formatFileSize(2.4 * 1024 * 1024), '2.4 MB');
  assert.equal(replaceExtension('camera.IMG.JPG', 'image/webp'), 'camera.IMG.webp');
  assert.equal(replaceExtension('avatar.png', 'image/jpeg'), 'avatar.jpg');
});
