import { z } from 'zod';
import { dateSchema } from '@/shared/api';
import { supportTicketStatusSchema } from '@/shared/staff-api';
import { SOCKET_EVENTS } from './socket-events';

export const SUPPORT_TICKET_EVENT_KIND = {
  CREATED: 'created',
  MESSAGE: 'message',
  CLOSED: 'closed',
} as const;

export const SUPPORT_READ_BY = {
  AUTHOR: 'author',
  STAFF: 'staff',
} as const;

const supportEventAttachmentSchema = z.object({
  id: z.number(),
  url: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number(),
  width: z.number(),
  height: z.number(),
});

export const SUPPORT_EVENT_SCHEMAS = {
  [SOCKET_EVENTS.SUPPORT_MESSAGE]: z.object({
    ticketId: z.number(),
    message: z.object({
      id: z.number(),
      text: z.string(),
      createdAt: dateSchema,
      fromStaff: z.boolean(),
      authorName: z.string(),
      isRead: z.boolean(),
      attachments: z.array(supportEventAttachmentSchema).default([]),
    }),
  }),
  [SOCKET_EVENTS.SUPPORT_READ]: z.object({
    ticketId: z.number(),
    by: z.enum(SUPPORT_READ_BY),
  }),
  [SOCKET_EVENTS.SUPPORT_TICKET]: z.object({
    ticketId: z.number(),
    kind: z.enum(SUPPORT_TICKET_EVENT_KIND),
    awaitingStaff: z.boolean(),
    status: supportTicketStatusSchema,
  }),
};
