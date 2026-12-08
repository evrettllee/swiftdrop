import {
  MEDIA_ALLOWED_IMAGE_MIME_TYPES,
  MEDIA_IMAGE_MAX_BYTES,
  MEDIA_IMAGE_MAX_HEIGHT,
  MEDIA_IMAGE_MAX_PIXELS,
  MEDIA_IMAGE_MAX_WIDTH,
  MEDIA_IMAGE_MIN_DIMENSION,
  MEDIA_IMAGE_OUTPUT_QUALITY,
  MEDIA_IMAGE_PNG_COMPRESSION_LEVEL,
} from '@/integrations/media/constants/media.constants';
import type { ImageProcessingPolicy } from '@/integrations/media/types/media.types';
import { TICKET_ID_ROUTE_PARAM } from './support.constants';

export const SUPPORT_MESSAGE_ID_PARAM = 'messageId';
export const SUPPORT_ATTACHMENT_ID_PARAM = 'attachmentId';

export const SUPPORT_ATTACHMENT_FILE_FIELD = 'files';
export const SUPPORT_ATTACHMENT_STORAGE_PREFIX = 'support/tickets';
export const SUPPORT_ATTACHMENT_MAX_FILES = 3;
export const SUPPORT_ATTACHMENT_MAX_FILE_BYTES = MEDIA_IMAGE_MAX_BYTES;
export const SUPPORT_ATTACHMENT_MAX_TOTAL_BYTES =
  SUPPORT_ATTACHMENT_MAX_FILES * SUPPORT_ATTACHMENT_MAX_FILE_BYTES;
export const SUPPORT_ATTACHMENT_FIELD_SIZE_BYTES = 16 * 1024;
export const SUPPORT_TICKET_MULTIPART_MAX_FIELDS = 4;
export const SUPPORT_TICKET_MULTIPART_MAX_PARTS =
  SUPPORT_TICKET_MULTIPART_MAX_FIELDS + SUPPORT_ATTACHMENT_MAX_FILES;
export const SUPPORT_MESSAGE_MULTIPART_MAX_FIELDS = 1;
export const SUPPORT_MESSAGE_MULTIPART_MAX_PARTS =
  SUPPORT_MESSAGE_MULTIPART_MAX_FIELDS + SUPPORT_ATTACHMENT_MAX_FILES;

export const SUPPORT_ATTACHMENT_FILENAME_PREFIX = 'support-photo';
export const SUPPORT_ATTACHMENT_DEFAULT_EXTENSION = 'bin';

export const SUPPORT_ATTACHMENT_ROUTES = {
  AUTHOR_ATTACHMENT: `${TICKET_ID_ROUTE_PARAM}/messages/:${SUPPORT_MESSAGE_ID_PARAM}/attachments/:${SUPPORT_ATTACHMENT_ID_PARAM}`,
  STAFF_ATTACHMENT: `tickets/${TICKET_ID_ROUTE_PARAM}/messages/:${SUPPORT_MESSAGE_ID_PARAM}/attachments/:${SUPPORT_ATTACHMENT_ID_PARAM}`,
} as const;

export const SUPPORT_ATTACHMENT_CLEANUP_REASONS = {
  UPLOAD_FAILED: 'support_attachment_upload_failed',
  PERSIST_FAILED: 'support_message_persist_failed',
} as const;

export const SUPPORT_ATTACHMENT_MESSAGES = {
  MESSAGE_ID_INVALID: 'Некорректный номер сообщения',
  ATTACHMENT_ID_INVALID: 'Некорректный номер вложения',
  ATTACHMENT_NOT_FOUND: 'Вложение не найдено',
  TEXT_OR_PHOTO_REQUIRED: 'Укажите текст сообщения или прикрепите хотя бы одно фото',
  TOO_MANY_FILES: 'Можно прикрепить не более 3 фотографий',
  COMBINED_TOO_LARGE: 'Суммарный размер фотографий не должен превышать 15 МБ',
  STORAGE_UNAVAILABLE: 'Сервис хранения файлов временно недоступен',
  OUTPUT_TOO_LARGE: 'Размер обработанного изображения превышает 5 МБ',
} as const;

export const SUPPORT_IMAGE_POLICY: ImageProcessingPolicy = {
  maxInputBytes: MEDIA_IMAGE_MAX_BYTES,
  allowedMimeTypes: MEDIA_ALLOWED_IMAGE_MIME_TYPES,
  minDimension: MEDIA_IMAGE_MIN_DIMENSION,
  maxWidth: MEDIA_IMAGE_MAX_WIDTH,
  maxHeight: MEDIA_IMAGE_MAX_HEIGHT,
  maxPixels: MEDIA_IMAGE_MAX_PIXELS,
  quality: MEDIA_IMAGE_OUTPUT_QUALITY,
  pngCompressionLevel: MEDIA_IMAGE_PNG_COMPRESSION_LEVEL,
};
