import { requireSupabase } from './supabase';

const BLOCKED_EXTENSIONS = new Set(['heic', 'heif']);
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BYTES = 10 * 1024 * 1024;

export async function uploadProductImage(file: File, userId: string): Promise<string> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  if (BLOCKED_EXTENSIONS.has(ext) || file.type === 'image/heic' || file.type === 'image/heif') {
    throw new Error(
      'HEIC/HEIF photos are not supported in all browsers. Please switch iPhone Camera to "Most Compatible" (JPEG) or pick a JPG/PNG/WebP photo.'
    );
  }

  if (file.size > MAX_BYTES) {
    throw new Error('Please choose a photo under 10 MB.');
  }

  const normalizedExt = ext === 'jpg' ? 'jpeg' : ext;
  const fallbackContentType = normalizedExt ? `image/${normalizedExt}` : 'image/jpeg';
  const contentType = file.type || fallbackContentType;

  if (!ALLOWED_TYPES.has(contentType)) {
    throw new Error('Please upload a JPG, PNG, or WebP image.');
  }

  const safeExt = ext || (contentType.split('/')[1] ?? 'jpg');
  const filePath = `${userId}/${Date.now()}-${crypto.randomUUID()}.${safeExt}`;

  const supabase = requireSupabase();
  const { error: uploadError } = await supabase.storage
    .from('product-images')
    .upload(filePath, file, {
      cacheControl: '3600',
      contentType,
      upsert: false,
    });

  if (uploadError) throw uploadError;

  const { data } = supabase.storage
    .from('product-images')
    .getPublicUrl(filePath);

  return data.publicUrl;
}
