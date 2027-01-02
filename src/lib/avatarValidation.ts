export const AVATARS_BUCKET = 'avatars';
export const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_AVATAR_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const BLOCKED_EXTENSIONS = new Set(['heic', 'heif']);

export type AvatarValidationResult =
  | { ok: true; contentType: string; ext: string }
  | { ok: false; error: string };

export function validateAvatarFile(file: {
  name: string;
  type: string;
  size: number;
}): AvatarValidationResult {
  const rawExt = file.name.split('.').pop()?.toLowerCase() || '';

  if (
    BLOCKED_EXTENSIONS.has(rawExt) ||
    file.type === 'image/heic' ||
    file.type === 'image/heif'
  ) {
    return {
      ok: false,
      error:
        'HEIC/HEIF photos are not supported in all browsers. Please upload a JPG, PNG, or WebP photo.',
    };
  }

  if (file.size <= 0) {
    return { ok: false, error: 'Selected file is empty.' };
  }

  if (file.size > MAX_AVATAR_BYTES) {
    return { ok: false, error: 'Profile photo must be under 5 MB.' };
  }

  const normalizedExt = rawExt === 'jpg' ? 'jpeg' : rawExt;
  const fallbackContentType = normalizedExt ? `image/${normalizedExt}` : '';
  const contentType = file.type || fallbackContentType;

  if (!ALLOWED_AVATAR_TYPES.has(contentType)) {
    return { ok: false, error: 'Please select a JPEG, PNG, or WebP image.' };
  }

  const ext =
    contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : 'jpg';
  return { ok: true, contentType, ext };
}

export function buildAvatarStoragePath(userId: string, ext: string): string {
  const cleanUserId = userId.trim();
  const safeExt = ext === 'png' || ext === 'webp' ? ext : 'jpg';
  const nonce =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : Math.random().toString(36).slice(2);
  return `${cleanUserId}/${Date.now()}-${nonce}.${safeExt}`;
}
