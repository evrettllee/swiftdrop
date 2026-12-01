import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import { ISSUE_PATH_SEPARATOR, VALIDATION_ERROR_MESSAGE } from '@/common/constants/http.constants';
import { NUL_CHARACTER } from '@/common/constants/list.constants';
import { TICKET_TOPIC_VALUES } from '@/common/enums/support-ticket.enum';
import { unknownParameterError } from '@/common/schemas/list-query.schema';
import { SUPPORT_ATTACHMENT_MESSAGES } from '../constants/support-attachments.constants';
import { SUPPORT_MESSAGES, SUPPORT_TEXT_LIMITS } from '../constants/support.constants';
import {
  createTicketSchema,
  positiveId,
  sendTicketMessageSchema,
  subjectSchema,
  validateSubjectForTopic,
} from './support.dto';

const MULTIPART_FORM_DATA_PREFIX = 'multipart/form-data';
const POSITIVE_INTEGER_TEXT_PATTERN = /^[1-9]\d{0,9}$/;

function characterCount(value: string): number {
  return Array.from(value).length;
}

const multipartOrderIdSchema = z
  .string({ error: SUPPORT_MESSAGES.ORDER_ID_INVALID })
  .trim()
  .regex(POSITIVE_INTEGER_TEXT_PATTERN, { error: SUPPORT_MESSAGES.ORDER_ID_INVALID })
  .transform((value) => Number(value))
  .pipe(positiveId(SUPPORT_MESSAGES.ORDER_ID_INVALID));

const supportOptionalTextSchema = z
  .string({ error: SUPPORT_MESSAGES.TEXT_INVALID })
  .trim()
  .refine((text) => characterCount(text) <= SUPPORT_TEXT_LIMITS.MESSAGE_MAX, {
    error: SUPPORT_MESSAGES.TEXT_INVALID,
  })
  .refine((text) => !text.includes(NUL_CHARACTER), {
    error: SUPPORT_MESSAGES.TEXT_FORBIDDEN_CHARACTER,
  })
  .transform((text) => (characterCount(text) === 0 ? null : text));

export const createTicketMultipartSchema = z
  .strictObject(
    {
      topic: z.enum(TICKET_TOPIC_VALUES, { error: SUPPORT_MESSAGES.TOPIC_INVALID }),
      subject: subjectSchema.optional(),
      orderId: multipartOrderIdSchema.optional(),
      message: supportOptionalTextSchema.optional().default(null),
    },
    { error: unknownParameterError },
  )
  .superRefine(validateSubjectForTopic)
  .transform((body) => ({
    topic: body.topic,
    subject: body.subject ?? null,
    orderId: body.orderId ?? null,
    message: body.message,
  }));

export type CreateTicketPayload = z.infer<typeof createTicketMultipartSchema>;

export const sendTicketMessageMultipartSchema = z.strictObject(
  { text: supportOptionalTextSchema.optional().default(null) },
  { error: unknownParameterError },
);

export type SendTicketMessagePayload = z.infer<typeof sendTicketMessageMultipartSchema>;

function isMultipartContentType(rawHeader: string | string[] | undefined): boolean {
  const value = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;

  return (
    typeof value === 'string' && value.trim().toLowerCase().startsWith(MULTIPART_FORM_DATA_PREFIX)
  );
}

function parseWithSchema<T>(schema: z.ZodType<T>, rawBody: unknown): T {
  const result = schema.safeParse(rawBody);

  if (!result.success) {
    throw new BadRequestException({
      message: VALIDATION_ERROR_MESSAGE,
      errors: result.error.issues.map((issue) => ({
        field: issue.path.join(ISSUE_PATH_SEPARATOR),
        message: issue.message,
      })),
    });
  }

  return result.data;
}

export function parseCreateTicketRequest(
  contentType: string | string[] | undefined,
  rawBody: unknown,
  files: readonly Express.Multer.File[],
): CreateTicketPayload {
  if (!isMultipartContentType(contentType)) {
    return parseWithSchema(createTicketSchema, rawBody);
  }

  const dto = parseWithSchema(createTicketMultipartSchema, rawBody ?? {});
  if (dto.message === null && files.length === 0) {
    throw new BadRequestException(SUPPORT_ATTACHMENT_MESSAGES.TEXT_OR_PHOTO_REQUIRED);
  }

  return dto;
}

export function parseSendMessageRequest(
  contentType: string | string[] | undefined,
  rawBody: unknown,
  files: readonly Express.Multer.File[],
): SendTicketMessagePayload {
  if (!isMultipartContentType(contentType)) {
    return parseWithSchema(sendTicketMessageSchema, rawBody);
  }

  const dto = parseWithSchema(sendTicketMessageMultipartSchema, rawBody ?? {});
  if (dto.text === null && files.length === 0) {
    throw new BadRequestException(SUPPORT_ATTACHMENT_MESSAGES.TEXT_OR_PHOTO_REQUIRED);
  }

  return dto;
}
