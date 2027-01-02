import React, { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, AlertCircle, Loader2, Trash2 } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { uploadAvatarImage, validateAvatarFile } from '../lib/uploadAvatar';
import { UserAvatar } from './UserAvatar';

interface AvatarUploaderProps {
  label?: string;
  accentColorClass?: string;
}

export const AvatarUploader: React.FC<AvatarUploaderProps> = ({
  label = 'Profile Photo',
  accentColorClass = 'bg-emerald-800 hover:bg-emerald-900',
}) => {
  const { currentUser, updateUserProfile } = useMarketplace();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string>('Optimizing photo...');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (localPreview) {
        URL.revokeObjectURL(localPreview);
      }
    };
  }, [localPreview]);

  if (!currentUser) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    setSuccessMsg(null);

    const validation = validateAvatarFile(file);
    if (!validation.ok) {
      setErrorMsg(validation.error);
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    if (localPreview) URL.revokeObjectURL(localPreview);
    setLocalPreview(previewUrl);
    setUploadStatus('Optimizing photo...');
    setUploading(true);

    try {
      let sizeSummary = '';
      const publicUrl = await uploadAvatarImage(file, currentUser.id, (progress) => {
        setUploadStatus(progress.message);
        if (progress.result?.summary) {
          sizeSummary = progress.result.summary;
        }
      });
      const res = await updateUserProfile({ avatarUrl: publicUrl });
      if (!res.success) {
        throw new Error(res.error || 'Unable to save profile photo.');
      }
      setLocalPreview(null);
      URL.revokeObjectURL(previewUrl);
      setSuccessMsg(
        sizeSummary
          ? `Profile photo updated (${sizeSummary}).`
          : 'Profile photo updated.'
      );
    } catch (err: any) {
      setLocalPreview(null);
      URL.revokeObjectURL(previewUrl);
      setErrorMsg(err?.message || 'Unable to upload profile photo.');
    } finally {
      setUploading(false);
    }
  };

  const handleRemovePhoto = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setUploading(true);
    try {
      const res = await updateUserProfile({ avatarUrl: '' });
      if (!res.success) {
        throw new Error(res.error || 'Unable to remove profile photo.');
      }
      setSuccessMsg('Profile photo removed.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to remove profile photo.');
    } finally {
      setUploading(false);
    }
  };

  const displaySrc = localPreview || currentUser.avatarUrl;

  return (
    <div className="space-y-2.5">
      <div className="text-xs font-bold text-stone-700">{label}</div>
      <div className="flex flex-wrap items-center gap-4">
        <div className="relative">
          <UserAvatar
            src={displaySrc}
            name={currentUser.fullName}
            email={currentUser.email}
            sizeClass="w-16 h-16"
            textClass="text-xl"
          />
          {uploading && (
            <div className="absolute inset-0 rounded-full bg-stone-900/50 flex items-center justify-center">
              <Loader2 className="w-5 h-5 text-white animate-spin" />
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
              onChange={handleFileChange}
              className="hidden"
              aria-label="Upload profile photo"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className={`${accentColorClass} text-white text-xs font-bold px-3.5 py-2 rounded-lg transition-colors flex items-center gap-1.5 disabled:opacity-50`}
            >
              {uploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Camera className="w-3.5 h-3.5" />
              )}
              <span>
                {uploading
                  ? uploadStatus
                  : currentUser.avatarUrl
                  ? 'Change Photo'
                  : 'Upload Avatar'}
              </span>
            </button>

            {currentUser.avatarUrl && !uploading && (
              <button
                type="button"
                onClick={handleRemovePhoto}
                className="text-xs font-semibold text-rose-600 hover:bg-rose-50 px-2.5 py-2 rounded-lg transition-colors flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove</span>
              </button>
            )}
          </div>
          <p className="text-[11px] text-stone-500">
            JPEG, PNG, WebP, or HEIC &bull; Max 10 MB (auto-optimized to ~150 KB)
          </p>
        </div>
      </div>

      {errorMsg && (
        <p className="text-[11px] font-medium text-rose-600 flex items-center gap-1" role="alert">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </p>
      )}
      {successMsg && !errorMsg && (
        <p className="text-[11px] font-medium text-emerald-700 flex items-center gap-1" role="status">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{successMsg}</span>
        </p>
      )}
    </div>
  );
};
