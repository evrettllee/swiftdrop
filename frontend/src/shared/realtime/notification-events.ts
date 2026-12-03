import { z } from 'zod';
import { dateSchema, notificationItemSchema } from '@/shared/api';
import { SOCKET_EVENTS } from './socket-events';

export const NOTIFICATION_EVENT_SCHEMAS = {
  [SOCKET_EVENTS.NOTIFICATION_NEW]: z.object({
    notification: notificationItemSchema,
  }),
  [SOCKET_EVENTS.NOTIFICATION_READ]: z.object({
    notificationId: z.number().int().positive(),
    readAt: dateSchema,
  }),
  [SOCKET_EVENTS.NOTIFICATION_READ_BATCH]: z.object({
    notificationIds: z.array(z.number().int().positive()),
    readAt: dateSchema,
  }),
  [SOCKET_EVENTS.NOTIFICATION_READ_ALL]: z.object({
    updatedCount: z.number().int().nonnegative(),
    readAt: dateSchema,
  }),
};
