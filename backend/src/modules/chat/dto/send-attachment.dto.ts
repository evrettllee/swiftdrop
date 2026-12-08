import { z } from 'zod';
import { MESSAGE_FIELD_LENGTH } from '@/common/constants/field-lengths.constants';
import { CHAT_VALIDATION_MESSAGES, NUL_CHARACTER } from '../constants/chat.constants';

function characterCount(value: string): number {
  return Array.from(value).length;
}

export const sendAttachmentSchema = z.strictObject({
  content: z
    .string({ error: CHAT_VALIDATION_MESSAGES.CONTENT_INVALID })
    .trim()
    .refine(
      (content) => characterCount(content) <= MESSAGE_FIELD_LENGTH.CONTENT,
      CHAT_VALIDATION_MESSAGES.CONTENT_TOO_LONG,
    )
    .refine(
      (content) => !content.includes(NUL_CHARACTER),
      CHAT_VALIDATION_MESSAGES.CONTENT_FORBIDDEN_CHARACTER,
    )
    .transform((content) => (characterCount(content) === 0 ? null : content))
    .optional()
    .default(null),
});

export type SendAttachmentDto = z.infer<typeof sendAttachmentSchema>;
