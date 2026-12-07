export const CHAT_MESSAGE_MAX_LENGTH = 1000;
export const CHAT_ATTACHMENT_MAX_FILES = 5;
export const CHAT_ATTACHMENT_MAX_SIZE_MB = 5;
export const CHAT_ATTACHMENT_MAX_TOTAL_SIZE_MB = 25;
export const BYTES_PER_MIB = 1024 * 1024;
export const CHAT_ATTACHMENT_MAX_BYTES = CHAT_ATTACHMENT_MAX_SIZE_MB * BYTES_PER_MIB;
export const CHAT_ATTACHMENT_MAX_TOTAL_BYTES = CHAT_ATTACHMENT_MAX_TOTAL_SIZE_MB * BYTES_PER_MIB;
export const CHAT_ATTACHMENT_ALLOWED_MIME_TYPES: readonly string[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
];
export const CHAT_ATTACHMENT_INPUT_ACCEPT = 'image/jpeg,image/png,image/webp';

export type AttachmentPolicy = {
  maxFiles: number;
  maxFileBytes: number;
  maxTotalBytes: number;
  allowedMimeTypes: readonly string[];
};

export const ORDER_CHAT_ATTACHMENT_POLICY: AttachmentPolicy = {
  maxFiles: CHAT_ATTACHMENT_MAX_FILES,
  maxFileBytes: CHAT_ATTACHMENT_MAX_BYTES,
  maxTotalBytes: CHAT_ATTACHMENT_MAX_TOTAL_BYTES,
  allowedMimeTypes: CHAT_ATTACHMENT_ALLOWED_MIME_TYPES,
};

export const CHAT_UI_TEXTS = {
  TODAY: 'Сегодня',
  READ: 'Прочитано',
  SENT: 'Отправлено',
  SEND: 'Отправить',
} as const;
