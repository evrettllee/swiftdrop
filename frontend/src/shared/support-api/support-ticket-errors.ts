import { z } from 'zod';
import { ApiError, HTTP_STATUS } from '@/shared/api';
import { resolveSupportAttachmentErrorMessage } from './support-attachments';

export const CREATE_TICKET_FAILURE = {
  ALREADY_OPEN: 'already_open',
  TOO_MANY: 'too_many',
  INVALID: 'invalid',
  OTHER: 'other',
} as const;

export type CreateTicketFailure =
  | { kind: typeof CREATE_TICKET_FAILURE.ALREADY_OPEN; ticketId: number | null }
  | { kind: typeof CREATE_TICKET_FAILURE.TOO_MANY }
  | {
      kind: typeof CREATE_TICKET_FAILURE.INVALID;
      message: string;
      fields: Partial<Record<string, string>>;
    }
  | { kind: typeof CREATE_TICKET_FAILURE.OTHER; error: unknown };

const alreadyOpenSchema = z.object({
  code: z.literal('TICKET_ALREADY_OPEN'),
  ticketId: z.number().nullable().optional(),
});

const INVALID_STATUSES = new Set<number>([
  HTTP_STATUS.BAD_REQUEST,
  HTTP_STATUS.CONTENT_TOO_LARGE,
  HTTP_STATUS.UNSUPPORTED_MEDIA_TYPE,
  HTTP_STATUS.UNPROCESSABLE_CONTENT,
]);

export function createTicketFailureOf(error: unknown): CreateTicketFailure {
  if (!(error instanceof ApiError)) {
    return { kind: CREATE_TICKET_FAILURE.OTHER, error };
  }
  const alreadyOpen = alreadyOpenSchema.safeParse(error.body);
  if (error.status === HTTP_STATUS.CONFLICT && alreadyOpen.success) {
    return {
      kind: CREATE_TICKET_FAILURE.ALREADY_OPEN,
      ticketId: alreadyOpen.data.ticketId ?? null,
    };
  }
  if (error.status === HTTP_STATUS.TOO_MANY_REQUESTS) {
    return { kind: CREATE_TICKET_FAILURE.TOO_MANY };
  }
  if (INVALID_STATUSES.has(error.status)) {
    return {
      kind: CREATE_TICKET_FAILURE.INVALID,
      message: resolveSupportAttachmentErrorMessage(error) ?? error.message,
      fields: Object.fromEntries(error.fieldErrors.map((item) => [item.field, item.message])),
    };
  }
  return { kind: CREATE_TICKET_FAILURE.OTHER, error };
}
