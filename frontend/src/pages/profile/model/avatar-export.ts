import {
  AVATAR_MAX_BYTES,
  AVATAR_OUTPUT_QUALITY,
  AVATAR_OUTPUT_SIZE,
  AVATAR_TEXTS,
} from '../config/avatar';
import { areAvatarDimensionsValid, type AvatarDimensions } from './avatar-binary-dimensions';
import { type AvatarCropState, computeExportSourceRect } from './avatar-crop-math';

type DecodedImageResource = {
  source: CanvasImageSource;
  dimensions: AvatarDimensions;
  release: () => void;
};

async function decodeWithImageElement(file: Blob): Promise<DecodedImageResource> {
  const url = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error(AVATAR_TEXTS.ERROR_DECODE));
      element.src = url;
    });

    return {
      source: img,
      dimensions: { width: img.naturalWidth, height: img.naturalHeight },
      release: () => URL.revokeObjectURL(url),
    };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

export async function decodeAvatarImage(file: Blob): Promise<DecodedImageResource> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        source: bitmap,
        dimensions: { width: bitmap.width, height: bitmap.height },
        release: () => bitmap.close(),
      };
    } catch {
      return decodeWithImageElement(file);
    }
  }

  return decodeWithImageElement(file);
}

function encodeCanvasBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

async function encodeAvatarCanvas(canvas: HTMLCanvasElement): Promise<File> {
  const webpBlob = await encodeCanvasBlob(canvas, 'image/webp', AVATAR_OUTPUT_QUALITY);
  const blob =
    webpBlob !== null && webpBlob.type === 'image/webp'
      ? webpBlob
      : await encodeCanvasBlob(canvas, 'image/png');

  if (blob === null || blob.size <= 0 || blob.size > AVATAR_MAX_BYTES) {
    throw new Error(
      blob !== null && blob.size > AVATAR_MAX_BYTES
        ? AVATAR_TEXTS.ERROR_SIZE
        : AVATAR_TEXTS.ERROR_DECODE,
    );
  }

  const extension = blob.type === 'image/webp' ? 'webp' : 'png';
  return new File([blob], `avatar.${extension}`, { type: blob.type });
}

export async function exportCroppedAvatarFile(file: Blob, crop: AvatarCropState): Promise<File> {
  const decoded = await decodeAvatarImage(file);

  try {
    if (!areAvatarDimensionsValid(decoded.dimensions.width, decoded.dimensions.height)) {
      throw new Error(AVATAR_TEXTS.ERROR_DIMENSIONS);
    }

    const canvas = document.createElement('canvas');
    canvas.width = AVATAR_OUTPUT_SIZE;
    canvas.height = AVATAR_OUTPUT_SIZE;
    const context = canvas.getContext('2d');

    if (context === null) {
      throw new Error(AVATAR_TEXTS.ERROR_DECODE);
    }

    const rect = computeExportSourceRect(crop, decoded.dimensions);
    context.clearRect(0, 0, AVATAR_OUTPUT_SIZE, AVATAR_OUTPUT_SIZE);
    context.drawImage(
      decoded.source,
      rect.sx,
      rect.sy,
      rect.sw,
      rect.sh,
      0,
      0,
      AVATAR_OUTPUT_SIZE,
      AVATAR_OUTPUT_SIZE,
    );

    return await encodeAvatarCanvas(canvas);
  } finally {
    decoded.release();
  }
}
