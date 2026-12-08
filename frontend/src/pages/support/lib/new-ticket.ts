import { getApiErrorMessage } from '@/shared/api';
import { isValidAttachmentSubmission } from '@/shared/ui/chat';
import {
  CREATE_TICKET_FAILURE,
  createTicketFailureOf,
  SUPPORT_TOPIC,
  type NewTicket,
  type SupportTopic,
} from '@/shared/support-api';
import { NEW_TICKET_TEXTS } from '../config/new-ticket';

export type NewTicketDraft = {
  topic: SupportTopic;
  subject: string;
  orderId: number | null;
  message: string;
};

export type NewTicketField = 'subject' | 'message';

export type NewTicketErrors = Partial<Record<NewTicketField, string>>;

const ID_PARAM_PATTERN = /^[1-9]\d{0,9}$/;
const MAX_ID = 2_147_483_647;

export function needsSubject(topic: SupportTopic): boolean {
  return topic === SUPPORT_TOPIC.OTHER;
}

export function validateDraft(draft: NewTicketDraft, attachmentCount = 0): NewTicketErrors {
  const errors: NewTicketErrors = {};

  if (needsSubject(draft.topic) && draft.subject.trim() === '') {
    errors.subject = NEW_TICKET_TEXTS.SUBJECT_REQUIRED;
  }

  if (!isValidAttachmentSubmission(draft.message, attachmentCount)) {
    errors.message = NEW_TICKET_TEXTS.MESSAGE_REQUIRED;
  }

  return errors;
}

export function toNewTicket(draft: NewTicketDraft, files: readonly File[] = []): NewTicket {
  return {
    topic: draft.topic,
    subject: needsSubject(draft.topic) ? draft.subject.trim() : null,
    orderId: draft.orderId,
    message: draft.message.trim(),
    ...(files.length > 0 ? { files } : {}),
  };
}

export function parseIdParam(raw: string | null): number | null {
  if (raw === null || !ID_PARAM_PATTERN.test(raw)) {
    return null;
  }

  const id = Number(raw);

  return id <= MAX_ID ? id : null;
}

const FIELDS: readonly NewTicketField[] = ['subject', 'message'];

export type NewTicketFailureOutcome =
  | { openTicketId: number }
  | { openTicketId: null; errors: NewTicketErrors; formError: string | null };

function isNewTicketField(name: string): name is NewTicketField {
  return FIELDS.some((field) => field === name);
}

export function newTicketFailureOutcome(error: unknown): NewTicketFailureOutcome {
  const failure = createTicketFailureOf(error);
  const fail = (
    formError: string | null,
    errors: NewTicketErrors = {},
  ): NewTicketFailureOutcome => ({
    openTicketId: null,
    errors,
    formError,
  });
  if (failure.kind === CREATE_TICKET_FAILURE.ALREADY_OPEN) {
    return failure.ticketId === null
      ? fail(NEW_TICKET_TEXTS.ALREADY_OPEN)
      : { openTicketId: failure.ticketId };
  }
  if (failure.kind === CREATE_TICKET_FAILURE.TOO_MANY) {
    return fail(NEW_TICKET_TEXTS.TOO_MANY);
  }
  if (failure.kind === CREATE_TICKET_FAILURE.INVALID) {
    const errors: NewTicketErrors = {};
    FIELDS.forEach((field) => {
      errors[field] = failure.fields[field];
    });
    const hasFieldError = FIELDS.some((field) => errors[field] !== undefined);
    return fail(hasFieldError ? null : failure.message, errors);
  }
  return fail(getApiErrorMessage(failure.error, NEW_TICKET_TEXTS.FAILED));
}

export function clearDraftFieldErrors(
  errors: NewTicketErrors,
  patch: Partial<NewTicketDraft>,
): NewTicketErrors {
  const next = { ...errors };
  for (const key of Object.keys(patch)) {
    if (isNewTicketField(key)) {
      delete next[key];
    }
  }
  return next;
}

export function withChosenOrder<T extends { orderId: number }>(
  orders: readonly T[],
  orderId: number | null,
  fallback: (orderId: number) => T,
): T[] {
  return orderId === null || orders.some((order) => order.orderId === orderId)
    ? [...orders]
    : [fallback(orderId), ...orders];
}
