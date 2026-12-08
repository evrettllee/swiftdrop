import { z } from 'zod';
import { NOTIFICATION_CATEGORY_VALUES } from '@/shared/config';
import { dateSchema } from './order';

export const NOTIFICATIONS_API_PATHS = {
  ROOT: '/notifications',
  UNREAD_COUNT: '/notifications/unread-count',
  READ_SELECTED: '/notifications/read-selected',
  READ_ALL: '/notifications/read-all',
  markRead: (notificationId: number): string => `/notifications/${notificationId}/read`,
} as const;

export const NOTIFICATION_NAVIGATION_SECTION = {
  PROFILE: 'profile',
  SECURITY: 'security',
} as const;

const positiveIntIdSchema = z.number().int().positive();

export const notificationNavigationPayloadSchema = z.object({
  orderId: positiveIntIdSchema.optional(),
  offerId: positiveIntIdSchema.optional(),
  paymentId: positiveIntIdSchema.optional(),
  messageId: positiveIntIdSchema.optional(),
  ticketId: positiveIntIdSchema.optional(),
  reviewId: positiveIntIdSchema.optional(),
  section: z
    .enum([NOTIFICATION_NAVIGATION_SECTION.PROFILE, NOTIFICATION_NAVIGATION_SECTION.SECURITY])
    .optional(),
});

export type NotificationNavigationPayload = z.infer<typeof notificationNavigationPayloadSchema>;

export const notificationItemSchema = z.object({
  notificationId: positiveIntIdSchema,
  category: z.enum(NOTIFICATION_CATEGORY_VALUES),
  eventType: z.string().min(1),
  title: z.string(),
  body: z.string(),
  payload: notificationNavigationPayloadSchema,
  isRead: z.boolean(),
  createdAt: dateSchema,
  readAt: dateSchema.nullable(),
});

export type NotificationItem = z.infer<typeof notificationItemSchema>;
