import { z } from 'zod';
import {
  ApiError,
  dateSchema,
  HTTP_STATUS,
  type HttpOptions,
  http,
  NETWORK_ERROR_STATUS,
} from '@/shared/api';
import {
  buildSendSupportMessageFormData,
  resolveSupportAttachmentErrorMessage,
  supportAttachmentSchema,
} from './support-attachments';
import { type SupportSide, supportTicketPath } from './support-tickets';

function messagesPath(side: SupportSide, ticketId: number): string {
  return `${supportTicketPath(side, ticketId)}/messages`;
}

export const SUPPORT_MESSAGES_LIMIT = 30;
export const SUPPORT_MESSAGE_MAX_LENGTH = 1000;

export const supportMessageSchema = z.object({
  id: z.number(),
  text: z.string(),
  createdAt: dateSchema,
  fromStaff: z.boolean(),
  authorName: z.string(),
  isRead: z.boolean(),
  attachments: z.array(supportAttachmentSchema).default([]),
});

export type SupportMessage = z.infer<typeof supportMessageSchema>;

const messagesPageSchema = z.object({
  items: z.array(supportMessageSchema),
  nextCursor: z.string().nullable(),
});

export type SupportMessagesPage = z.infer<typeof messagesPageSchema>;

export async function getSupportMessages(
  side: SupportSide,
  ticketId: number,
  cursor: string | null,
  options: HttpOptions = {},
): Promise<SupportMessagesPage> {
  const search = new URLSearchParams({ limit: String(SUPPORT_MESSAGES_LIMIT) });

  if (cursor !== null) {
    search.set('cursor', cursor);
  }

  return messagesPageSchema.parse(
    await http.get(`${messagesPath(side, ticketId)}?${search.toString()}`, options),
  );
}

export async function sendSupportMessage(
  side: SupportSide,
  ticketId: number,
  text: string,
  files: readonly File[] = [],
): Promise<SupportMessage> {
  const payload =
    files.length > 0 ? buildSendSupportMessageFormData(text, files) : { text };
  const answer = z
    .object({ message: supportMessageSchema })
    .parse(await http.post(messagesPath(side, ticketId), payload));

  return answer.message;
}

export async function markSupportRead(side: SupportSide, ticketId: number): Promise<void> {
  await http.post(`${supportTicketPath(side, ticketId)}/read`);
}

export const SUPPORT_SEND_FAILURE = {
  CLOSED: 'closed',
  TOO_MANY: 'too_many',
  VALIDATION: 'validation',
  UNAVAILABLE: 'unavailable',
  NETWORK: 'network',
  OTHER: 'other',
} as const;

export type SupportSendFailure = (typeof SUPPORT_SEND_FAILURE)[keyof typeof SUPPORT_SEND_FAILURE];

export type SupportSendErrorDetails = {
  kind: SupportSendFailure;
  message: string | null;
};

const ticketClosedSchema = z.object({ code: z.literal('TICKET_CLOSED') });

const VALIDATION_STATUSES = new Set<number>([
  HTTP_STATUS.BAD_REQUEST,
  HTTP_STATUS.CONTENT_TOO_LARGE,
  HTTP_STATUS.UNSUPPORTED_MEDIA_TYPE,
  HTTP_STATUS.UNPROCESSABLE_CONTENT,
]);

export function supportSendErrorDetails(error: unknown): SupportSendErrorDetails {
  if (!(error instanceof ApiError)) {
    return { kind: SUPPORT_SEND_FAILURE.NETWORK, message: null };
  }

  if (error.status === HTTP_STATUS.CONFLICT && ticketClosedSchema.safeParse(error.body).success) {
    return { kind: SUPPORT_SEND_FAILURE.CLOSED, message: null };
  }

  if (error.status === HTTP_STATUS.TOO_MANY_REQUESTS) {
    return { kind: SUPPORT_SEND_FAILURE.TOO_MANY, message: null };
  }

  if (VALIDATION_STATUSES.has(error.status)) {
    return {
      kind: SUPPORT_SEND_FAILURE.VALIDATION,
      message: resolveSupportAttachmentErrorMessage(error),
    };
  }

  if (error.status === HTTP_STATUS.SERVICE_UNAVAILABLE) {
    return {
      kind: SUPPORT_SEND_FAILURE.UNAVAILABLE,
      message: resolveSupportAttachmentErrorMessage(error),
    };
  }

  return error.status === NETWORK_ERROR_STATUS
    ? { kind: SUPPORT_SEND_FAILURE.NETWORK, message: null }
    : { kind: SUPPORT_SEND_FAILURE.OTHER, message: resolveSupportAttachmentErrorMessage(error) };
}

export function supportSendFailureOf(error: unknown): SupportSendFailure {
  return supportSendErrorDetails(error).kind;
}
