import { z } from 'zod';
import { DB_INTEGER_MAX } from '@/common/constants/database.constants';
import { orderIdParamSchema } from '@/modules/orders/dto/order-id-param.dto';
import { CHAT_VALIDATION_MESSAGES } from '../constants/chat.constants';

export const orderMessageParamSchema = orderIdParamSchema.extend({
  messageId: z.coerce
    .number({ error: CHAT_VALIDATION_MESSAGES.UP_TO_MESSAGE_ID_INVALID })
    .int(CHAT_VALIDATION_MESSAGES.UP_TO_MESSAGE_ID_INVALID)
    .positive(CHAT_VALIDATION_MESSAGES.UP_TO_MESSAGE_ID_INVALID)
    .max(DB_INTEGER_MAX, CHAT_VALIDATION_MESSAGES.UP_TO_MESSAGE_ID_INVALID),
});

export const orderMessageAttachmentParamSchema = orderMessageParamSchema.extend({
  attachmentId: z.coerce
    .number({ error: CHAT_VALIDATION_MESSAGES.ATTACHMENT_ID_INVALID })
    .int(CHAT_VALIDATION_MESSAGES.ATTACHMENT_ID_INVALID)
    .positive(CHAT_VALIDATION_MESSAGES.ATTACHMENT_ID_INVALID)
    .max(DB_INTEGER_MAX, CHAT_VALIDATION_MESSAGES.ATTACHMENT_ID_INVALID),
});

export type OrderMessageParamDto = z.infer<typeof orderMessageParamSchema>;
export type OrderMessageAttachmentParamDto = z.infer<typeof orderMessageAttachmentParamSchema>;
