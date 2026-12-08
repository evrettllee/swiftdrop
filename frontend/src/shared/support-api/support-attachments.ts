import { z } from 'zod';
import { ApiError, API_ERROR_MESSAGES, HTTP_STATUS } from '@/shared/api';
import {
  type AttachmentPolicy,
  BYTES_PER_MIB,
  CHAT_ATTACHMENT_ALLOWED_MIME_TYPES,
  CHAT_ATTACHMENT_MAX_SIZE_MB,
} from '@/shared/config';

export const SUPPORT_ATTACHMENT_MAX_FILES = 3;
export const SUPPORT_ATTACHMENT_MAX_SIZE_MB = CHAT_ATTACHMENT_MAX_SIZE_MB;
export const SUPPORT_ATTACHMENT_MAX_TOTAL_SIZE_MB = 15;
export const SUPPORT_ATTACHMENT_MAX_BYTES = SUPPORT_ATTACHMENT_MAX_SIZE_MB * BYTES_PER_MIB;
export const SUPPORT_ATTACHMENT_MAX_TOTAL_BYTES =
  SUPPORT_ATTACHMENT_MAX_TOTAL_SIZE_MB * BYTES_PER_MIB;

export const SUPPORT_ATTACHMENT_POLICY: AttachmentPolicy = {
  maxFiles: SUPPORT_ATTACHMENT_MAX_FILES,
  maxFileBytes: SUPPORT_ATTACHMENT_MAX_BYTES,
  maxTotalBytes: SUPPORT_ATTACHMENT_MAX_TOTAL_BYTES,
  allowedMimeTypes: CHAT_ATTACHMENT_ALLOWED_MIME_TYPES,
};

export const SUPPORT_MULTIPART_FIELD = {
  TOPIC: 'topic',
  SUBJECT: 'subject',
  ORDER_ID: 'orderId',
  MESSAGE: 'message',
  TEXT: 'text',
  FILES: 'files',
} as const;

export const SUPPORT_BACKEND_ERROR_FALLBACKS = {
  TOO_LARGE: 'Размер изображения не должен превышать 5 МБ',
  UNSUPPORTED_FORMAT: 'Поддерживаются только изображения JPEG, PNG и WebP',
  STORAGE_UNAVAILABLE: 'Сервис хранения файлов временно недоступен',
} as const;

export const supportAttachmentSchema = z.object({
  id: z.number(),
  url: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number(),
  width: z.number(),
  height: z.number(),
});

export type SupportAttachment = z.infer<typeof supportAttachmentSchema>;

export type CreateTicketMultipartInput = {
  topic: string;
  subject: string | null;
  orderId: number | null;
  message: string;
  files: readonly File[];
};

export function buildCreateTicketFormData(ticket: CreateTicketMultipartInput): FormData {
  const formData = new FormData();
  formData.append(SUPPORT_MULTIPART_FIELD.TOPIC, ticket.topic);

  if (ticket.subject !== null && ticket.subject.trim().length > 0) {
    formData.append(SUPPORT_MULTIPART_FIELD.SUBJECT, ticket.subject.trim());
  }

  if (ticket.orderId !== null) {
    formData.append(SUPPORT_MULTIPART_FIELD.ORDER_ID, String(ticket.orderId));
  }

  const trimmedMessage = ticket.message.trim();

  if (trimmedMessage.length > 0) {
    formData.append(SUPPORT_MULTIPART_FIELD.MESSAGE, trimmedMessage);
  }

  for (const file of ticket.files) {
    formData.append(SUPPORT_MULTIPART_FIELD.FILES, file);
  }

  return formData;
}

export function buildSendSupportMessageFormData(text: string, files: readonly File[]): FormData {
  const formData = new FormData();
  const trimmedText = text.trim();

  if (trimmedText.length > 0) {
    formData.append(SUPPORT_MULTIPART_FIELD.TEXT, trimmedText);
  }

  for (const file of files) {
    formData.append(SUPPORT_MULTIPART_FIELD.FILES, file);
  }

  return formData;
}

const STATUS_FALLBACKS: Partial<Record<number, string>> = {
  [HTTP_STATUS.CONTENT_TOO_LARGE]: SUPPORT_BACKEND_ERROR_FALLBACKS.TOO_LARGE,
  [HTTP_STATUS.UNSUPPORTED_MEDIA_TYPE]: SUPPORT_BACKEND_ERROR_FALLBACKS.UNSUPPORTED_FORMAT,
  [HTTP_STATUS.SERVICE_UNAVAILABLE]: SUPPORT_BACKEND_ERROR_FALLBACKS.STORAGE_UNAVAILABLE,
};

export function resolveSupportAttachmentErrorMessage(error: ApiError): string | null {
  const fallback = STATUS_FALLBACKS[error.status];

  if (fallback !== undefined && error.message === API_ERROR_MESSAGES.GENERIC) {
    return fallback;
  }

  return error.message === API_ERROR_MESSAGES.GENERIC ? null : error.message;
}
