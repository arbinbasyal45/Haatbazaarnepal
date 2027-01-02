import { requireSupabase } from './supabase';
import {
  AVATARS_BUCKET,
  ALLOWED_AVATAR_TYPES,
  MAX_AVATAR_BYTES,
  MAX_UPLOADED_AVATAR_BYTES,
  buildAvatarStoragePath,
  validateAvatarFile,
  type AvatarValidationResult,
} from './avatarValidation';
import {
  AVATAR_COMPRESSION_PRESET,
  compressImageFile,
  CompressedImageResult,
} from '../utils/imageCompression';

export {
  AVATARS_BUCKET,
  ALLOWED_AVATAR_TYPES,
  MAX_AVATAR_BYTES,
  MAX_UPLOADED_AVATAR_BYTES,
  buildAvatarStoragePath,
  validateAvatarFile,
  type AvatarValidationResult,
};

export interface AvatarUploadProgress {
  stage: 'optimizing' | 'uploading' | 'done';
  message: string;
  result?: CompressedImageResult;
}

export async function uploadAvatarImage(
  file: File,
  userId: string,
  onProgress?: (progress: AvatarUploadProgress) => void
): Promise<string> {
  if (!userId?.trim()) {
    throw new Error('You must be signed in to upload a profile photo.');
  }

  const validation = validateAvatarFile(file);
  if (!validation.ok) {
    throw new Error(validation.error);
  }

  onProgress?.({ stage: 'optimizing', message: 'Optimizing photo...' });
  const compressed = await compressImageFile(file, AVATAR_COMPRESSION_PRESET);
  const uploadFile = compressed.file;

  if (uploadFile.size > MAX_UPLOADED_AVATAR_BYTES) {
    throw new Error('Compressed avatar still exceeds the 5 MB storage limit. Please try another photo.');
  }

  const outputType = uploadFile.type || 'image/jpeg';
  const outputExt =
    outputType === 'image/png' ? 'png' : outputType === 'image/webp' ? 'webp' : 'jpg';
  const filePath = buildAvatarStoragePath(userId, outputExt);

  onProgress?.({
    stage: 'uploading',
    message: `Uploading (${compressed.summary})...`,
    result: compressed,
  });

  const supabase = requireSupabase();

  const { error: uploadError } = await supabase.storage
    .from(AVATARS_BUCKET)
    .upload(filePath, uploadFile, {
      cacheControl: '3600',
      contentType: outputType,
      upsert: false,
    });

  if (uploadError) {
    const msg = uploadError.message || 'Failed to upload avatar.';
    if (/bucket not found/i.test(msg)) {
      throw new Error(
        'The "avatars" storage bucket has not been created yet in Supabase. Run the updated storage section in supabase/schema.sql.'
      );
    }
    throw new Error(msg);
  }

  const { data } = supabase.storage.from(AVATARS_BUCKET).getPublicUrl(filePath);
  if (!data?.publicUrl) {
    throw new Error('Upload succeeded, but could not retrieve the public avatar URL.');
  }

  onProgress?.({
    stage: 'done',
    message: `Optimized: ${compressed.summary}`,
    result: compressed,
  });

  return data.publicUrl;
}
