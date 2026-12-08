import { AVATAR_ALLOWED_MIME_TYPES, AVATAR_MAX_BYTES, AVATAR_TEXTS } from '../config/avatar';
import {
  detectAvatarMagicFormat,
  isAnimatedPngBytes,
  isAnimatedWebpBytes,
  isHeicBytes,
} from './avatar-binary-checks';
import {
  areAvatarDimensionsValid,
  type AvatarDimensions,
  readHeaderDimensions,
} from './avatar-binary-dimensions';
import { decodeAvatarImage } from './avatar-export';

const HEIC_MIME_TYPES = new Set([
  'image/heic',
  'image/heif',
  'image/heic-sequence',
  'image/heif-sequence',
]);

export function validateAvatarFile(file: File): string | null {
  if (HEIC_MIME_TYPES.has(file.type.toLowerCase())) {
    return AVATAR_TEXTS.ERROR_HEIC;
  }

  if (file.type !== '' && !AVATAR_ALLOWED_MIME_TYPES.includes(file.type)) {
    return AVATAR_TEXTS.ERROR_TYPE;
  }

  if (file.size <= 0 || file.size > AVATAR_MAX_BYTES) {
    return AVATAR_TEXTS.ERROR_SIZE;
  }

  return null;
}

export async function validateAndInspectAvatarFile(file: File): Promise<AvatarDimensions> {
  const basicError = validateAvatarFile(file);
  if (basicError !== null) {
    throw new Error(basicError);
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const format = detectAvatarMagicFormat(bytes);

  if (format === null) {
    throw new Error(isHeicBytes(bytes) ? AVATAR_TEXTS.ERROR_HEIC : AVATAR_TEXTS.ERROR_TYPE);
  }

  if (
    (format === 'png' && isAnimatedPngBytes(bytes)) ||
    (format === 'webp' && isAnimatedWebpBytes(bytes))
  ) {
    throw new Error(AVATAR_TEXTS.ERROR_ANIMATED);
  }

  const headerDimensions = readHeaderDimensions(bytes, format);
  if (
    headerDimensions !== null &&
    !areAvatarDimensionsValid(headerDimensions.width, headerDimensions.height)
  ) {
    throw new Error(AVATAR_TEXTS.ERROR_DIMENSIONS);
  }

  const decoded = await decodeAvatarImage(file);
  try {
    if (!areAvatarDimensionsValid(decoded.dimensions.width, decoded.dimensions.height)) {
      throw new Error(AVATAR_TEXTS.ERROR_DIMENSIONS);
    }
    return decoded.dimensions;
  } finally {
    decoded.release();
  }
}
