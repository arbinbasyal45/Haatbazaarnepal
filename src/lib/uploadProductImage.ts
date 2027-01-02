import { requireSupabase } from './supabase';
import {
  compressImageFile,
  CompressedImageResult,
  MAX_RAW_IMAGE_BYTES,
  PRODUCT_COMPRESSION_PRESET,
  getFileExtension,
  isSupportedInputImage,
} from '../utils/imageCompression';

export interface ProductUploadProgress {
  stage: 'optimizing' | 'uploading' | 'done';
  message: string;
  result?: CompressedImageResult;
}

export async function uploadProductImage(
  file: File,
  userId: string,
  onProgress?: (progress: ProductUploadProgress) => void
): Promise<string> {
  if (file.size <= 0) {
    throw new Error('Selected photo is empty.');
  }

  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new Error('Please choose a photo under 10 MB.');
  }

  if (!isSupportedInputImage(file)) {
    throw new Error('Please upload a JPG, PNG, WebP, or HEIC/HEIF image.');
  }

  onProgress?.({ stage: 'optimizing', message: 'Optimizing photo...' });
  const compressed = await compressImageFile(file, PRODUCT_COMPRESSION_PRESET);
  const uploadFile = compressed.file;

  const contentType = uploadFile.type || 'image/jpeg';
  const extFromMime =
    contentType === 'image/webp' ? 'webp' : contentType === 'image/png' ? 'png' : 'jpg';
  const safeExt = getFileExtension(uploadFile.name) || extFromMime;
  const filePath = `${userId}/${Date.now()}-${crypto.randomUUID()}.${safeExt}`;

  onProgress?.({
    stage: 'uploading',
    message: `Uploading (${compressed.summary})...`,
    result: compressed,
  });

  const supabase = requireSupabase();
  const { error: uploadError } = await supabase.storage
    .from('product-images')
    .upload(filePath, uploadFile, {
      cacheControl: '3600',
      contentType,
      upsert: false,
    });

  if (uploadError) throw uploadError;

  const { data } = supabase.storage.from('product-images').getPublicUrl(filePath);
  onProgress?.({
    stage: 'done',
    message: `Optimized: ${compressed.summary}`,
    result: compressed,
  });

  return data.publicUrl;
}
