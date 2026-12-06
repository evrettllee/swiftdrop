import {
  detectImageMagicFormat,
  type ImageMagicFormat,
  isAnimatedPngBytes,
  isAnimatedWebpBytes,
  isHeicBytes,
} from '@/shared/lib/forms';

export type AvatarImageFormat = ImageMagicFormat;

export { isAnimatedPngBytes, isAnimatedWebpBytes, isHeicBytes };

export const detectAvatarMagicFormat = detectImageMagicFormat;
