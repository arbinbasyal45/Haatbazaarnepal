export const MAX_RAW_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

export const SUPPORTED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const SUPPORTED_IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif']);
const HEIC_EXTENSIONS = new Set(['heic', 'heif']);

export interface CompressionOptions {
  maxSide?: number;
  targetBytes?: number;
  qualities?: number[];
}

export const PRODUCT_COMPRESSION_PRESET: Required<CompressionOptions> = {
  maxSide: 1280,
  targetBytes: 350 * 1024, // ~350 KB
  qualities: [0.82, 0.74, 0.66],
};

export const AVATAR_COMPRESSION_PRESET: Required<CompressionOptions> = {
  maxSide: 512,
  targetBytes: 150 * 1024, // ~150 KB
  qualities: [0.82, 0.74, 0.66],
};

export interface CompressedImageResult {
  file: File;
  originalSize: number;
  compressedSize: number;
  width: number;
  height: number;
  outputType: string;
  keptOriginal: boolean;
  summary: string;
}

export function formatFileSize(bytes: number): string {
  const safe = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  if (safe < 1024) return `${safe} B`;
  if (safe < 1024 * 1024) return `${Math.round(safe / 1024)} KB`;
  return `${(safe / (1024 * 1024)).toFixed(1)} MB`;
}

export function getFileExtension(name: string): string {
  return name.split('.').pop()?.toLowerCase() || '';
}

export function isHeicFile(file: { name: string; type: string }): boolean {
  const ext = getFileExtension(file.name);
  const type = (file.type || '').toLowerCase();
  return HEIC_EXTENSIONS.has(ext) || type === 'image/heic' || type === 'image/heif';
}

export function resolveInputMimeType(file: { name: string; type: string }): string {
  const type = (file.type || '').toLowerCase().trim();
  if (type) return type;
  const ext = getFileExtension(file.name);
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'heic') return 'image/heic';
  if (ext === 'heif') return 'image/heif';
  return '';
}

export function isSupportedInputImage(file: { name: string; type: string }): boolean {
  const mime = resolveInputMimeType(file);
  if (SUPPORTED_IMAGE_MIME_TYPES.has(mime)) return true;
  if (!mime) {
    return SUPPORTED_IMAGE_EXTENSIONS.has(getFileExtension(file.name));
  }
  return false;
}

export function calculateResizedDimensions(
  width: number,
  height: number,
  maxSide: number
): { width: number; height: number } {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  const longest = Math.max(safeW, safeH);
  if (longest <= maxSide) {
    return { width: safeW, height: safeH };
  }
  const scale = maxSide / longest;
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
  };
}

export function shouldKeepOriginalFile(
  originalBytes: number,
  compressedBytes: number,
  originalType: string
): boolean {
  const lower = originalType.toLowerCase();
  // Never keep raw HEIC/HEIF since non-Safari browsers cannot display it
  if (lower === 'image/heic' || lower === 'image/heif') return false;
  return compressedBytes >= originalBytes;
}

export function replaceExtension(fileName: string, mimeType: string): string {
  const base = fileName.replace(/\.[^.]+$/, '') || 'photo';
  if (mimeType === 'image/webp') return `${base}.webp`;
  if (mimeType === 'image/png') return `${base}.png`;
  return `${base}.jpg`;
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

async function decodeImageSource(file: File): Promise<{
  source: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fall through to HTMLImageElement fallback
    }
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      if (isHeicFile(file)) {
        reject(
          new Error(
            'This browser cannot decode HEIC/HEIF photos. Please switch iPhone Camera to "Most Compatible" (JPEG) or upload a JPG, PNG, or WebP photo.'
          )
        );
      } else {
        reject(new Error(`Unable to read "${file.name}". Please choose a valid image file.`));
      }
    };
    img.src = objectUrl;
  });
}

export async function compressImageFile(
  file: File,
  options: CompressionOptions = PRODUCT_COMPRESSION_PRESET
): Promise<CompressedImageResult> {
  if (file.size <= 0) {
    throw new Error(`"${file.name}" is empty. Please choose another image.`);
  }

  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new Error(`"${file.name}" exceeds the 10 MB size limit.`);
  }

  const inputMime = resolveInputMimeType(file);
  if (!isSupportedInputImage(file)) {
    throw new Error('Please upload a valid image file (JPEG, PNG, WebP, or HEIC/HEIF).');
  }

  const maxSide = options.maxSide ?? PRODUCT_COMPRESSION_PRESET.maxSide;
  const targetBytes = options.targetBytes ?? PRODUCT_COMPRESSION_PRESET.targetBytes;
  const qualities =
    options.qualities && options.qualities.length > 0
      ? options.qualities
      : PRODUCT_COMPRESSION_PRESET.qualities;

  const decoded = await decodeImageSource(file);
  try {
    const target = calculateResizedDimensions(decoded.width, decoded.height, maxSide);
    const canvas = document.createElement('canvas');
    canvas.width = target.width;
    canvas.height = target.height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image compression is unavailable in this browser.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(decoded.source, 0, 0, target.width, target.height);

    // Prefer WebP; fall back cleanly to JPEG if browser lacks WebP encoding
    let encodingMime: 'image/webp' | 'image/jpeg' = 'image/webp';
    let bestBlob = await canvasToBlob(canvas, encodingMime, qualities[0]);
    if (!bestBlob || bestBlob.type !== 'image/webp') {
      encodingMime = 'image/jpeg';
      bestBlob = await canvasToBlob(canvas, encodingMime, qualities[0]);
    }

    if (!bestBlob) {
      throw new Error('Unable to compress image in this browser.');
    }

    // Step quality down slightly only if still above the target size
    for (let i = 1; i < qualities.length && bestBlob.size > targetBytes; i++) {
      const candidate = await canvasToBlob(canvas, encodingMime, qualities[i]);
      if (candidate && candidate.type === encodingMime) {
        bestBlob = candidate;
      }
    }

    const keepOriginal = shouldKeepOriginalFile(file.size, bestBlob.size, inputMime);
    const finalFile = keepOriginal
      ? file
      : new File([bestBlob], replaceExtension(file.name, bestBlob.type || encodingMime), {
          type: bestBlob.type || encodingMime,
          lastModified: Date.now(),
        });

    const outputType = finalFile.type || inputMime || encodingMime;
    const summary = keepOriginal
      ? `${formatFileSize(file.size)} (kept original)`
      : `${formatFileSize(file.size)} → ${formatFileSize(finalFile.size)}`;

    console.debug(`[imageCompression] ${file.name}: ${summary} (${target.width}x${target.height}, ${outputType})`);

    return {
      file: finalFile,
      originalSize: file.size,
      compressedSize: finalFile.size,
      width: target.width,
      height: target.height,
      outputType,
      keptOriginal: keepOriginal,
      summary,
    };
  } finally {
    decoded.cleanup();
  }
}
