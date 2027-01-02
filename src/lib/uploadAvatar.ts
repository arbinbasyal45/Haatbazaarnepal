import { requireSupabase } from './supabase';
import {
  AVATARS_BUCKET,
  ALLOWED_AVATAR_TYPES,
  MAX_AVATAR_BYTES,
  buildAvatarStoragePath,
  validateAvatarFile,
  type AvatarValidationResult,
} from './avatarValidation';

export {
  AVATARS_BUCKET,
  ALLOWED_AVATAR_TYPES,
  MAX_AVATAR_BYTES,
  buildAvatarStoragePath,
  validateAvatarFile,
  type AvatarValidationResult,
};

export async function uploadAvatarImage(file: File, userId: string): Promise<string> {
  if (!userId?.trim()) {
    throw new Error('You must be signed in to upload a profile photo.');
  }

  const validation = validateAvatarFile(file);
  if (!validation.ok) {
    throw new Error(validation.error);
  }

  const filePath = buildAvatarStoragePath(userId, validation.ext);
  const supabase = requireSupabase();

  const { error: uploadError } = await supabase.storage
    .from(AVATARS_BUCKET)
    .upload(filePath, file, {
      cacheControl: '3600',
      contentType: validation.contentType,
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
  return data.publicUrl;
}
