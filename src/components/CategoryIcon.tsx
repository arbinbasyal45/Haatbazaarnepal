import React, { useEffect, useState } from 'react';
import {
  Baby,
  BookOpen,
  Camera,
  Car,
  Cpu,
  Dumbbell,
  Flower2,
  Footprints,
  Gamepad2,
  Gem,
  Headphones,
  HeartPulse,
  Laptop,
  Music,
  Package,
  Palette,
  PawPrint,
  Shirt,
  ShoppingBag,
  ShoppingBasket,
  Smartphone,
  Sofa,
  Sparkles,
  Tv,
  UtensilsCrossed,
  Watch,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import {
  getUsableProductImageUrl,
  resolveCategoryIconKey,
  type CategoryIconInput,
  type CategoryIconKey,
} from '../utils/categoryIcons';

const ICON_COMPONENTS: Record<CategoryIconKey, LucideIcon> = {
  shirt: Shirt,
  cpu: Cpu,
  smartphone: Smartphone,
  laptop: Laptop,
  headphones: Headphones,
  camera: Camera,
  tv: Tv,
  watch: Watch,
  footprints: Footprints,
  sparkles: Sparkles,
  'heart-pulse': HeartPulse,
  utensils: UtensilsCrossed,
  sofa: Sofa,
  dumbbell: Dumbbell,
  book: BookOpen,
  baby: Baby,
  gamepad: Gamepad2,
  car: Car,
  'shopping-basket': ShoppingBasket,
  palette: Palette,
  gem: Gem,
  'shopping-bag': ShoppingBag,
  music: Music,
  paw: PawPrint,
  flower: Flower2,
  wrench: Wrench,
  package: Package,
};

interface CategoryIconProps extends CategoryIconInput {
  iconKey?: CategoryIconKey;
  className?: string;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({
  iconKey,
  name,
  slug,
  iconName,
  className = 'w-6 h-6 text-stone-800 stroke-[1.75]',
}) => {
  const resolved = iconKey || resolveCategoryIconKey({ name, slug, iconName });
  const Icon = ICON_COMPONENTS[resolved] || Package;
  return <Icon className={className} aria-hidden="true" />;
};

interface CategoryIconTileProps extends CategoryIconInput {
  iconKey?: CategoryIconKey;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const TILE_SIZES: Record<'sm' | 'md' | 'lg', { box: string; icon: string }> = {
  sm: { box: 'w-10 h-10 p-2 rounded-lg', icon: 'w-5 h-5' },
  md: { box: 'w-14 h-14 p-3 rounded-xl', icon: 'w-7 h-7' },
  lg: { box: 'w-16 h-16 p-3.5 rounded-2xl', icon: 'w-8 h-8' },
};

export const CategoryIconTile: React.FC<CategoryIconTileProps> = ({
  iconKey,
  name,
  slug,
  iconName,
  size = 'md',
  className = '',
}) => {
  const cfg = TILE_SIZES[size];
  return (
    <div
      className={`aspect-square shrink-0 bg-stone-50 border border-stone-200/90 flex items-center justify-center transition-colors ${cfg.box} ${className}`}
    >
      <CategoryIcon
        iconKey={iconKey}
        name={name}
        slug={slug}
        iconName={iconName}
        className={`${cfg.icon} text-stone-800 stroke-[1.75] object-contain transition-colors group-hover:text-emerald-900`}
      />
    </div>
  );
};

interface ProductImageProps {
  images?: ReadonlyArray<string | null | undefined> | null;
  imageIndex?: number;
  alt: string;
  categoryName?: string | null;
  categorySlug?: string | null;
  className?: string;
  placeholderClassName?: string;
  iconContainerSize?: 'sm' | 'md' | 'lg';
  showPlaceholderLabel?: boolean;
  loading?: 'lazy' | 'eager';
}

/**
 * Displays a real uploaded product photo with object-cover, or falls back to
 * a clean neutral category-matched dark-outline icon placeholder if the image
 * is missing, invalid, a legacy stock placeholder, or fails to load.
 */
export const ProductImage: React.FC<ProductImageProps> = ({
  images,
  imageIndex = 0,
  alt,
  categoryName,
  categorySlug,
  className = 'w-full h-full object-cover',
  placeholderClassName = 'w-full h-full bg-stone-50 flex flex-col items-center justify-center gap-1.5 text-stone-400',
  iconContainerSize = 'md',
  showPlaceholderLabel = false,
  loading = 'lazy',
}) => {
  const src = getUsableProductImageUrl(images, imageIndex);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  useEffect(() => {
    setFailedSrc(null);
  }, [src]);

  if (!src || failedSrc === src) {
    return (
      <div
        className={placeholderClassName}
        role="img"
        aria-label={alt || categoryName || 'Product image unavailable'}
      >
        <CategoryIconTile
          name={categoryName}
          slug={categorySlug}
          size={iconContainerSize}
          className="bg-white border-stone-200/80"
        />
        {showPlaceholderLabel && (
          <span className="text-[10px] font-medium text-stone-400 px-2 text-center line-clamp-1">
            {categoryName || 'No photo yet'}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      loading={loading}
      onError={() => setFailedSrc(src)}
    />
  );
};
