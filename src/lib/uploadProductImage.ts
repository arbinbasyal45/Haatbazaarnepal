import { supabase } from './supabaseClient'; // adjust to your Supabase client import


const BLOCKED_EXTENSIONS = new Set(['heic', 'heif']);


export async function uploadProductImage(file: File, userId: string): Promise<string> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';


  if (BLOCKED_EXTENSIONS.has(ext) || file.type === 'image/heic' || file.type === 'image/heif') {
    throw new Error(
      'HEIC/HEIF photos are not supported in all browsers. Please switch iPhone Camera to "Most Compatible" (JPEG) or pick a JPG/PNG/WebP photo.'
    );
  }


  const safeExt = ext || (file.type.split('/')[1] ?? 'jpg');
  const filePath = ${userId}/${Date.now()}-${crypto.randomUUID()}.${safeExt};


  const { error: uploadError } = await supabase.storage
    .from('product-images')
    .upload(filePath, file, {
      cacheControl: '3600',
      contentType: file.type || image/${safeExt},
      upsert: false,
    });


  if (uploadError) throw uploadError;


  const { data } = supabase.storage
    .from('product-images')
    .getPublicUrl(filePath);


  return data.publicUrl;
}
