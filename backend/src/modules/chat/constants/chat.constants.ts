import { MESSAGE_FIELD_LENGTH } from '@/common/constants/field-lengths.constants';
import { ORDER_BUSY_MESSAGE, ORDER_NOT_FOUND_MESSAGE } from '@/common/constants/orders.constants';
import { MS_PER_MINUTE } from '@/common/constants/time.constants';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import type { UserThrottleOptions } from '@/common/guards/user-throttle.guard';
import { STORAGE_MIME_TYPE } from '@/integrations/storage/constants/storage.constants';
import type { StorageMimeType } from '@/integrations/storage/types/storage.types';
import { ORDER_ID_ROUTE_PARAM } from '@/modules/orders/constants/orders.constants';

export const CHAT_ATTACHMENT_MESSAGE_PARAM = 'messageId';
export const CHAT_ATTACHMENT_ID_ROUTE_PARAM = `:${CHAT_ATTACHMENT_MESSAGE_PARAM}`;
export const CHAT_ATTACHMENT_PARAM = 'attachmentId';
export const CHAT_ATTACHMENT_ID_PARAM = `:${CHAT_ATTACHMENT_PARAM}`;
export const CHAT_ATTACHMENT_FILE_FIELD = 'files';
export const CHAT_ATTACHMENT_STORAGE_PREFIX = 'chat/orders';

export const CHAT_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const CHAT_IMAGE_MIN_DIMENSION = 1;
export const CHAT_IMAGE_MAX_WIDTH = 8192;
export const CHAT_IMAGE_MAX_HEIGHT = 8192;
export const CHAT_IMAGE_MAX_PIXELS = 25_000_000;
export const CHAT_IMAGE_OUTPUT_QUALITY = 85;
export const CHAT_IMAGE_PNG_COMPRESSION_LEVEL = 9;
export const CHAT_IMAGE_CONCURRENCY_LIMIT = 4;
export const CHAT_IMAGE_QUEUE_LIMIT = 16;

export const CHAT_ATTACHMENT_MAX_FILES = 5;
export const CHAT_ATTACHMENT_MAX_TOTAL_BYTES = CHAT_ATTACHMENT_MAX_FILES * CHAT_IMAGE_MAX_BYTES;
export const CHAT_ATTACHMENT_MAX_FIELDS = 1;
export const CHAT_ATTACHMENT_MAX_PARTS = CHAT_ATTACHMENT_MAX_FIELDS + CHAT_ATTACHMENT_MAX_FILES;
export const CHAT_ATTACHMENT_FIELD_SIZE_BYTES = 16 * 1024;
export const CHAT_ATTACHMENT_FILENAME_PREFIX = 'photo';
export const CHAT_ATTACHMENT_DEFAULT_EXTENSION = 'bin';

export const CHAT_ATTACHMENT_HEADERS = {
  CONTENT_TYPE: 'Content-Type',
  CONTENT_LENGTH: 'Content-Length',
  X_CONTENT_TYPE_OPTIONS: 'X-Content-Type-Options',
  NOSNIFF: 'nosniff',
  CACHE_CONTROL: 'Cache-Control',
  CONTENT_DISPOSITION: 'Content-Disposition',
} as const;

export const CHAT_IMAGE_ALLOWED_MIME_TYPES: readonly StorageMimeType[] = [
  STORAGE_MIME_TYPE.JPEG,
  STORAGE_MIME_TYPE.PNG,
  STORAGE_MIME_TYPE.WEBP,
];

// Routes: the chat of an order lives under the order.
export const CHAT_ROUTES = {
  BASE: 'orders',
  MESSAGES: `${ORDER_ID_ROUTE_PARAM}/messages`,
  ATTACHMENTS: `${ORDER_ID_ROUTE_PARAM}/messages/attachments`,
  MESSAGE_ATTACHMENT: `${ORDER_ID_ROUTE_PARAM}/messages/${CHAT_ATTACHMENT_ID_ROUTE_PARAM}/attachment`,
  MESSAGE_ATTACHMENT_ITEM: `${ORDER_ID_ROUTE_PARAM}/messages/${CHAT_ATTACHMENT_ID_ROUTE_PARAM}/attachments/${CHAT_ATTACHMENT_ID_PARAM}`,
  READ: `${ORDER_ID_ROUTE_PARAM}/messages/read`,
} as const;

// History pages, from the newest message back.
export const CHAT_PAGE_SIZE_MIN = 1;
export const CHAT_PAGE_SIZE_DEFAULT = 30;
export const CHAT_PAGE_SIZE_MAX = 50;

// Sending: per user, not per address, so the two sides of one network do not share a limit.
export const CHAT_SEND_THROTTLE_KEY = 'chat-send';
export const CHAT_SEND_THROTTLE_LIMIT = 20;
export const CHAT_SEND_THROTTLE_TTL_MS = MS_PER_MINUTE;
// Postgres text cannot hold this character: the insert would fail with 500.
export const NUL_CHARACTER = '\u0000';

// The order still waits for its courier: a message is refused as not open yet, not as closed.
export const CHAT_NOT_OPEN_STATUSES = [
  ORDER_STATUS.PENDING,
  ORDER_STATUS.AWAITING_CONFIRMATION,
  ORDER_STATUS.CONFIRMED,
  ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT,
] as const;

// Validation
export const CHAT_VALIDATION_MESSAGES = {
  BEFORE_ID_INVALID: 'Некорректный номер сообщения',
  LIMIT_INVALID: `Размер страницы: от ${CHAT_PAGE_SIZE_MIN} до ${CHAT_PAGE_SIZE_MAX}`,
  CONTENT_INVALID: 'Сообщение должно быть текстом',
  CONTENT_EMPTY: 'Сообщение не может быть пустым',
  CONTENT_TOO_LONG: `Сообщение должно содержать не больше ${MESSAGE_FIELD_LENGTH.CONTENT} символов`,
  CONTENT_FORBIDDEN_CHARACTER: 'Сообщение содержит недопустимый символ',
  UP_TO_MESSAGE_ID_INVALID: 'Некорректный номер сообщения',
  ATTACHMENT_REQUIRED: 'Прикрепите хотя бы одно изображение',
  TOO_MANY_FILES: 'Можно прикрепить не более 5 фотографий',
  COMBINED_TOO_LARGE: 'Суммарный размер фотографий не должен превышать 25 МБ',
  OUTPUT_TOO_LARGE: 'Размер обработанного изображения превышает 5 МБ',
  ATTACHMENT_ID_INVALID: 'Некорректный номер вложения',
  ATTACHMENT_EMPTY: 'Файл изображения не должен быть пустым',
  ATTACHMENT_TOO_LARGE: 'Размер изображения не должен превышать 5 МБ',
  ATTACHMENT_UNSUPPORTED_FORMAT: 'Поддерживаются только изображения JPEG, PNG и WebP',
  ATTACHMENT_ANIMATED_UNSUPPORTED: 'Анимированные изображения не поддерживаются',
  ATTACHMENT_INVALID_IMAGE: 'Некорректный или повреждённый файл изображения',
  ATTACHMENT_DIMENSIONS_INVALID: 'Размеры изображения превышают допустимый предел',
  MULTIPART_INVALID: 'Некорректные данные формы загрузки',
} as const;

export const CHAT_ATTACHMENT_CLEANUP_REASONS = {
  UPLOAD_FAILED: 'chat_attachment_upload_failed',
  PERSIST_FAILED: 'chat_message_persist_failed',
} as const;

// Errors: a foreign order answers as GET /orders/:id does, so it cannot be told from a missing one.
export const CHAT_ERROR_MESSAGES = {
  ORDER_NOT_FOUND: ORDER_NOT_FOUND_MESSAGE,
  ATTACHMENT_NOT_FOUND: 'Вложение сообщения не найдено',
  STORAGE_UNAVAILABLE: 'Сервис хранения файлов временно недоступен',
  CHAT_CLOSED: 'Чат закрыт: заказ завершён',
  // No courier has taken the order yet, so there is no one to write to.
  CHAT_NOT_OPEN: 'Чат откроется, когда курьер примет заказ',
  // The order row is held by a status change: the same answer as other operations on an order.
  BUSY: ORDER_BUSY_MESSAGE,
  TOO_MANY_MESSAGES: 'Слишком много сообщений. Подождите минуту',
} as const;

export const CHAT_SEND_THROTTLE: UserThrottleOptions = {
  key: CHAT_SEND_THROTTLE_KEY,
  limit: CHAT_SEND_THROTTLE_LIMIT,
  ttlMs: CHAT_SEND_THROTTLE_TTL_MS,
  message: CHAT_ERROR_MESSAGES.TOO_MANY_MESSAGES,
};
