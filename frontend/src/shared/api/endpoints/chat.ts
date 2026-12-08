import { z } from 'zod';
import { ApiError, http, type HttpOptions } from '../http';
import { API_ERROR_MESSAGES, HTTP_STATUS, NETWORK_ERROR_STATUS } from '../request-config';
import { dateSchema, ORDERS_API_PATHS } from './order';

// The chat of an order lives under the order; the client of the order and its courier read it.
export const CHAT_API_PATHS = {
  messages: (orderId: number) => `${ORDERS_API_PATHS.ORDERS}/${orderId}/messages`,
  attachments: (orderId: number) => `${ORDERS_API_PATHS.ORDERS}/${orderId}/messages/attachments`,
  read: (orderId: number) => `${ORDERS_API_PATHS.ORDERS}/${orderId}/messages/read`,
} as const;

const CHAT_ATTACHMENT_FIELD = {
  FILES: 'files',
  CONTENT: 'content',
} as const;

const CHAT_BACKEND_ERROR_FALLBACKS = {
  TOO_LARGE: 'Размер изображения не должен превышать 5 МБ',
  UNSUPPORTED_FORMAT: 'Поддерживаются только изображения JPEG, PNG и WebP',
  STORAGE_UNAVAILABLE: 'Сервис хранения файлов временно недоступен',
} as const;

const CHAT_HISTORY_PARAM = {
  BEFORE_ID: 'beforeId',
  LIMIT: 'limit',
} as const;

// Messages of one page of the history, from the newest back: the default of the backend (it takes
// 1 to 50).
export const CHAT_PAGE_SIZE = 30;

// Who wrote a message: must match the roles of the backend.
export const CHAT_SENDER_ROLE = {
  CLIENT: 'client',
  COURIER: 'courier',
} as const;

export type ChatSenderRole = (typeof CHAT_SENDER_ROLE)[keyof typeof CHAT_SENDER_ROLE];

export const chatAttachmentSchema = z.object({
  attachmentId: z.number(),
  url: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().nullable(),
  width: z.number().nullable(),
  height: z.number().nullable(),
});

export type ChatAttachment = z.infer<typeof chatAttachmentSchema>;

export const chatMessageSchema = z.object({
  messageId: z.number(),
  senderRole: z.enum(CHAT_SENDER_ROLE),
  content: z.string(),
  attachmentUrl: z.string().nullable().default(null),
  attachments: z.array(chatAttachmentSchema).default([]),
  sentAt: dateSchema,
  isRead: z.boolean(),
});

export type ChatMessage = z.infer<typeof chatMessageSchema>;

// Response of GET /api/orders/:orderId/messages: one page, oldest first; nextBeforeId asks for the
// older page and is null on the oldest one. unreadCount: messages to the user not read yet.
// canSend: the order is with its courier, so the chat takes new messages.
export const chatHistorySchema = z.object({
  items: z.array(chatMessageSchema),
  nextBeforeId: z.number().nullable(),
  unreadCount: z.number(),
  canSend: z.boolean(),
});

export type ChatHistory = z.infer<typeof chatHistorySchema>;

// Response of POST /api/orders/:orderId/messages.
const sentChatMessageSchema = z.object({ message: chatMessageSchema });

// Response of POST /api/orders/:orderId/messages/read: how many were marked now and how many
// messages to the user are still unread.
export const chatReadResultSchema = z.object({
  readCount: z.number(),
  unreadCount: z.number(),
});

export type ChatReadResult = z.infer<typeof chatReadResultSchema>;

type ChatHistoryPage = {
  // The id of the oldest message shown: the page before it. Without it, the newest page.
  beforeId?: number;
  limit?: number;
};

export async function getChatHistory(
  orderId: number,
  { beforeId, limit = CHAT_PAGE_SIZE }: ChatHistoryPage = {},
  options: HttpOptions = {},
): Promise<ChatHistory> {
  const query = new URLSearchParams({ [CHAT_HISTORY_PARAM.LIMIT]: String(limit) });

  if (beforeId !== undefined) {
    query.set(CHAT_HISTORY_PARAM.BEFORE_ID, String(beforeId));
  }

  return chatHistorySchema.parse(
    await http.get(`${CHAT_API_PATHS.messages(orderId)}?${query.toString()}`, options),
  );
}

// The backend trims the message and answers with the saved one. The same message comes to every
// open tab with message:new, so the caller keeps one copy of it by its id.
export async function sendChatMessage(orderId: number, content: string): Promise<ChatMessage> {
  const { message } = sentChatMessageSchema.parse(
    await http.post(CHAT_API_PATHS.messages(orderId), { content }),
  );

  return message;
}

export async function sendChatAttachment(
  orderId: number,
  files: readonly File[],
  content?: string,
  options: HttpOptions = {},
): Promise<ChatMessage> {
  const formData = new FormData();

  for (const file of files) {
    formData.append(CHAT_ATTACHMENT_FIELD.FILES, file);
  }

  const trimmedContent = content?.trim() ?? '';

  if (trimmedContent.length > 0) {
    formData.append(CHAT_ATTACHMENT_FIELD.CONTENT, trimmedContent);
  }

  const { message } = sentChatMessageSchema.parse(
    await http.post(CHAT_API_PATHS.attachments(orderId), formData, options),
  );

  return message;
}

// Marks the messages to the user read up to the id, in any status of the order; marking the same
// messages again changes nothing.
export async function markChatRead(
  orderId: number,
  upToMessageId: number,
): Promise<ChatReadResult> {
  return chatReadResultSchema.parse(
    await http.post(CHAT_API_PATHS.read(orderId), { upToMessageId }),
  );
}

export const CHAT_SEND_FAILURE = {
  CONFLICT: 'conflict',
  TOO_MANY: 'too_many',
  VALIDATION: 'validation',
  UNAVAILABLE: 'unavailable',
  NETWORK: 'network',
} as const;

export type ChatSendFailureKind = (typeof CHAT_SEND_FAILURE)[keyof typeof CHAT_SEND_FAILURE];

export type ChatSendFailure = { kind: ChatSendFailureKind; message: string };

const FAILURE_KINDS: Partial<Record<number, ChatSendFailureKind>> = {
  [HTTP_STATUS.CONFLICT]: CHAT_SEND_FAILURE.CONFLICT,
  [HTTP_STATUS.TOO_MANY_REQUESTS]: CHAT_SEND_FAILURE.TOO_MANY,
  [HTTP_STATUS.BAD_REQUEST]: CHAT_SEND_FAILURE.VALIDATION,
  [HTTP_STATUS.UNPROCESSABLE_CONTENT]: CHAT_SEND_FAILURE.VALIDATION,
  [HTTP_STATUS.CONTENT_TOO_LARGE]: CHAT_SEND_FAILURE.VALIDATION,
  [HTTP_STATUS.UNSUPPORTED_MEDIA_TYPE]: CHAT_SEND_FAILURE.VALIDATION,
  [HTTP_STATUS.SERVICE_UNAVAILABLE]: CHAT_SEND_FAILURE.UNAVAILABLE,
  [NETWORK_ERROR_STATUS]: CHAT_SEND_FAILURE.NETWORK,
};

const FAILURE_FALLBACKS: Partial<Record<number, string>> = {
  [HTTP_STATUS.CONTENT_TOO_LARGE]: CHAT_BACKEND_ERROR_FALLBACKS.TOO_LARGE,
  [HTTP_STATUS.UNSUPPORTED_MEDIA_TYPE]: CHAT_BACKEND_ERROR_FALLBACKS.UNSUPPORTED_FORMAT,
  [HTTP_STATUS.SERVICE_UNAVAILABLE]: CHAT_BACKEND_ERROR_FALLBACKS.STORAGE_UNAVAILABLE,
};

export function toChatSendFailure(error: unknown): ChatSendFailure | null {
  if (!(error instanceof ApiError)) {
    return null;
  }

  const kind = FAILURE_KINDS[error.status];

  if (kind === undefined) {
    return null;
  }

  const fallback = FAILURE_FALLBACKS[error.status];
  const message =
    fallback !== undefined && error.message === API_ERROR_MESSAGES.GENERIC
      ? fallback
      : error.message;

  return { kind, message };
}
