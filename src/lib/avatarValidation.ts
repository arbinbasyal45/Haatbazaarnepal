export const AVATARS_BUCKET = 'avatars';
export const MAX_AVATAR_BYTES = 10 * 1024 * 1024; // 10 MB raw input limit (compressed <= ~150 KB before upload)
export const MAX_UPLOADED_AVATAR_BYTES = 5 * 1024 * 1024; // Matches Supabase bucket file_size_limit
export const ALLOWED_AVATAR_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

export type AvatarValidationResult =
  | { ok: true; contentType: string; ext: string }
  | { ok: false; error: string };

export function validateAvatarFile(file: {
  name: string;
  type: string;
  size: number;
}): AvatarValidationResult {
  const rawExt = file.name.split('.').pop()?.toLowerCase() || '';

  if (file.size <= 0) {
    return { ok: false, error: 'Selected file is empty.' };
  }

  if (file.size > MAX_AVATAR_BYTES) {
    return { ok: false, error: 'Raw image must be under 10 MB.' };
  }

  const normalizedExt = rawExt === 'jpg' ? 'jpeg' : rawExt;
  const fallbackContentType = normalizedExt ? `image/${normalizedExt}` : '';
  const contentType = (file.type || fallbackContentType).toLowerCase();

  if (!ALLOWED_AVATAR_TYPES.has(contentType)) {
    return { ok: false, error: 'Please select a JPEG, PNG, WebP, or HEIC/HEIF image.' };
  }

  const ext =
    contentType === 'image/png'
      ? 'png'
      : contentType === 'image/webp'
      ? 'webp'
      : contentType === 'image/heic'
      ? 'heic'
      : contentType === 'image/heif'
      ? 'heif'
      : 'jpg';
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
