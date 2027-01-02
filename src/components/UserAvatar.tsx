import React, { useEffect, useState } from 'react';

interface UserAvatarProps {
  src?: string | null;
  name?: string | null;
  email?: string | null;
  sizeClass?: string;
  textClass?: string;
  bgClass?: string;
  ringClass?: string;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  src,
  name,
  email,
  sizeClass = 'w-8 h-8',
  textClass = 'text-xs',
  bgClass = 'bg-emerald-800 text-white',
  ringClass = 'ring-2 ring-emerald-700/20',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const displayLabel = name?.trim() || email?.split('@')[0] || 'U';
  const initial = displayLabel.charAt(0).toUpperCase();
  const hasValidSrc = Boolean(src && src.trim() && !imgFailed);

  if (hasValidSrc) {
    return (
      <img
        src={src as string}
        alt={displayLabel}
        onError={() => setImgFailed(true)}
        className={`${sizeClass} rounded-full object-cover shrink-0 ${ringClass}`}
      />
    );
  }

  return (
    <div
      aria-label={displayLabel}
      className={`${sizeClass} rounded-full ${bgClass} font-bold flex items-center justify-center shrink-0 ${textClass}`}
    >
      {initial}
    </div>
  );
};
