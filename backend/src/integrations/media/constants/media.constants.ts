import { STORAGE_MIME_TYPE } from '@/integrations/storage/constants/storage.constants';
import type { StorageMimeType } from '@/integrations/storage/types/storage.types';

export const MEDIA_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const MEDIA_IMAGE_MIN_DIMENSION = 1;
export const MEDIA_IMAGE_MAX_WIDTH = 8192;
export const MEDIA_IMAGE_MAX_HEIGHT = 8192;
export const MEDIA_IMAGE_MAX_PIXELS = 25_000_000;
export const MEDIA_IMAGE_OUTPUT_QUALITY = 85;
export const MEDIA_IMAGE_PNG_COMPRESSION_LEVEL = 9;
export const MEDIA_IMAGE_CONCURRENCY_LIMIT = 4;
export const MEDIA_IMAGE_QUEUE_LIMIT = 16;

export const MEDIA_ALLOWED_IMAGE_MIME_TYPES: readonly StorageMimeType[] = [
  STORAGE_MIME_TYPE.JPEG,
  STORAGE_MIME_TYPE.PNG,
  STORAGE_MIME_TYPE.WEBP,
];

export const MEDIA_VALIDATION_MESSAGES = {
  IMAGE_REQUIRED: 'Прикрепите изображение',
  IMAGE_EMPTY: 'Файл изображения не должен быть пустым',
  IMAGE_TOO_LARGE: 'Размер изображения не должен превышать 5 МБ',
  IMAGE_UNSUPPORTED_FORMAT: 'Поддерживаются только изображения JPEG, PNG и WebP',
  IMAGE_HEIC_UNSUPPORTED:
    'Формат HEIC не поддерживается. Загрузите изображение в формате JPEG, PNG или WebP',
  IMAGE_ANIMATED_UNSUPPORTED: 'Анимированные изображения не поддерживаются',
  IMAGE_INVALID: 'Некорректный или повреждённый файл изображения',
  IMAGE_DIMENSIONS_INVALID: 'Размеры изображения превышают допустимый предел',
} as const;

export const MEDIA_UNAVAILABLE_MESSAGE = 'Сервис хранения файлов временно недоступен';

export const MEDIA_CACHE_CONTROL_NO_STORE = 'private, no-store';

export const MEDIA_RESPONSE_HEADERS = {
  CONTENT_TYPE: 'Content-Type',
  CONTENT_LENGTH: 'Content-Length',
  X_CONTENT_TYPE_OPTIONS: 'X-Content-Type-Options',
  NOSNIFF: 'nosniff',
  CACHE_CONTROL: 'Cache-Control',
  CONTENT_DISPOSITION: 'Content-Disposition',
  VARY: 'Vary',
  VARY_COOKIE: 'Cookie',
  ETAG: 'ETag',
  IF_NONE_MATCH: 'if-none-match',
} as const;
