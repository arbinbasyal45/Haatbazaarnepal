import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_AVATAR_BYTES,
  buildAvatarStoragePath,
  validateAvatarFile,
} from './avatarValidation';

test('validateAvatarFile accepts JPEG, PNG, WebP, and HEIC within 10 MB raw limit', () => {
  const jpg = validateAvatarFile({ name: 'photo.jpg', type: 'image/jpeg', size: 1024 * 500 });
  assert.equal(jpg.ok, true);
  if (jpg.ok) assert.equal(jpg.ext, 'jpg');

  const png = validateAvatarFile({ name: 'avatar.png', type: 'image/png', size: 1024 * 500 });
  assert.equal(png.ok, true);
  if (png.ok) assert.equal(png.ext, 'png');

  const webp = validateAvatarFile({ name: 'me.webp', type: 'image/webp', size: MAX_AVATAR_BYTES });
  assert.equal(webp.ok, true);
  if (webp.ok) assert.equal(webp.ext, 'webp');

  const heic = validateAvatarFile({ name: 'iphone.heic', type: 'image/heic', size: 1024 * 1200 });
  assert.equal(heic.ok, true);
  if (heic.ok) assert.equal(heic.ext, 'heic');
});

test('validateAvatarFile rejects unsupported MIME types, empty, and > 10 MB raw files', () => {
  assert.equal(
    validateAvatarFile({ name: 'anim.gif', type: 'image/gif', size: 1024 }).ok,
    false
  );
  assert.equal(
    validateAvatarFile({ name: 'doc.pdf', type: 'application/pdf', size: 1024 }).ok,
    false
  );
  assert.equal(
    validateAvatarFile({ name: 'empty.png', type: 'image/png', size: 0 }).ok,
    false
  );
  assert.equal(
    validateAvatarFile({ name: 'big.jpg', type: 'image/jpeg', size: MAX_AVATAR_BYTES + 1 }).ok,
    false
  );
});

test('buildAvatarStoragePath scopes uploads inside userId folder', () => {
  const path = buildAvatarStoragePath('user-123', 'png');
  assert.ok(path.startsWith('user-123/'));
  assert.ok(path.endsWith('.png'));
});
