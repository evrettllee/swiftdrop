import { z } from 'zod';
import { DB_INTEGER_MAX } from '@/common/constants/database.constants';
import { SUPPORT_ATTACHMENT_MESSAGES } from '../constants/support-attachments.constants';
import { SUPPORT_MESSAGES } from '../constants/support.constants';

function positiveId(message: string) {
  return z
    .number({ error: message })
    .int({ error: message })
    .positive({ error: message })
    .max(DB_INTEGER_MAX, { error: message });
}

export const supportAttachmentParamSchema = z.object({
  ticketId: z.coerce.number().pipe(positiveId(SUPPORT_MESSAGES.TICKET_ID_INVALID)),
  messageId: z.coerce.number().pipe(positiveId(SUPPORT_ATTACHMENT_MESSAGES.MESSAGE_ID_INVALID)),
  attachmentId: z.coerce
    .number()
    .pipe(positiveId(SUPPORT_ATTACHMENT_MESSAGES.ATTACHMENT_ID_INVALID)),
});

export type SupportAttachmentParamDto = z.infer<typeof supportAttachmentParamSchema>;
