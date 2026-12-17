import { z } from 'zod';
import { PAYMENT_STATUS, paymentRefundStatusSchema } from './payment';
import { orderReviewSummarySchema } from './review';
import { supportTicketStatusSchema } from './support-ticket';

export const ORDERS_API_PATHS = {
  ORDERS: '/orders',
  courier: (orderId: number) => `/orders/${orderId}/courier`,
} as const;

export const ORDER_CANCEL_SEGMENT = 'cancel';

export const ORDER_STATUS = {
  PENDING: 'pending',
  AWAITING_CONFIRMATION: 'awaiting_confirmation',
  CONFIRMED: 'confirmed',
  AWAITING_MANUAL_ASSIGNMENT: 'awaiting_manual_assignment',
  COURIER_ASSIGNED: 'courier_assigned',
  PICKED_UP: 'picked_up',
  IN_TRANSIT: 'in_transit',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled',
  REJECTED: 'rejected',
} as const;

export type OrderStatus = (typeof ORDER_STATUS)[keyof typeof ORDER_STATUS];

export const orderStatusSchema = z.enum(ORDER_STATUS);

export const ORDER_CANCELLED_BY = {
  CLIENT: 'client',
  SYSTEM: 'system',
  STAFF: 'staff',
} as const;
const paymentStatusSchema = z.enum(PAYMENT_STATUS);

// Dates arrive as ISO strings.
export const dateSchema = z.coerce.date();

const addressSchema = z.object({
  city: z.string(),
  street: z.string(),
  house: z.string(),
  apartment: z.string().nullable(),
});

const pointSchema = addressSchema.extend({
  latitude: z.number(),
  longitude: z.number(),
});

export const orderListItemSchema = z.object({
  orderId: z.number(),
  status: orderStatusSchema,
  price: z.number(),
  currency: z.string(),
  createdAt: dateSchema,
  estimatedDeliveryAt: dateSchema.nullable(),
  pickup: addressSchema,
  delivery: addressSchema,
  courier: z.object({ name: z.string() }).nullable(),
  hasReview: z.boolean().default(false),
});

export type OrderListItem = z.infer<typeof orderListItemSchema>;

export const orderSupportTicketSchema = z.object({
  ticketId: z.number(),
  status: supportTicketStatusSchema,
  awaitingStaff: z.boolean(),
  unreadCount: z.number(),
  lastMessageAt: dateSchema,
});

export type OrderSupportTicket = z.infer<typeof orderSupportTicketSchema>;

// Response of GET /api/orders/:orderId
export const orderDetailsSchema = z.object({
  orderId: z.number(),
  status: orderStatusSchema,
  price: z.number(),
  currency: z.string(),
  priceCoefficient: z.number(),
  distanceKm: z.number(),
  // The time of the trip given at the placement, in minutes: it stays the same while the arrival
  // estimate moves estimatedDeliveryAt. Null for orders placed before the backend kept it.
  estimatedMinutes: z.number().nullable(),
  estimatedDeliveryAt: dateSchema.nullable(),
  createdAt: dateSchema,
  paidAt: dateSchema.nullable(),
  confirmedAt: dateSchema.nullable(),
  serverNow: dateSchema,
  confirmationExpiresAt: dateSchema.nullable(),
  autoSearchEndsAt: dateSchema.nullable(),
  assignmentExpiresAt: dateSchema.nullable(),
  recipient: z.object({ name: z.string(), phone: z.string() }),
  parcel: z.object({
    weightKg: z.number(),
    lengthCm: z.number(),
    widthCm: z.number(),
    heightCm: z.number(),
    isFragile: z.boolean(),
  }),
  pickup: pointSchema,
  delivery: pointSchema,
  history: z.array(z.object({ status: orderStatusSchema, changedAt: dateSchema })),
  cancelledBy: z.enum(ORDER_CANCELLED_BY).nullable(),
  cancelReason: z.string().nullable().default(null),
  rejectionReason: z.string().nullable(),
  payment: z
    .object({
      status: paymentStatusSchema,
      amountUsd: z.number(),
      refundStatus: paymentRefundStatusSchema.nullable().default(null),
      refundRequiresReview: z.boolean().default(false),
      refundedAt: dateSchema.nullable().default(null),
    })
    .nullable(),
  supportTicket: orderSupportTicketSchema.nullable(),
  review: orderReviewSummarySchema.nullable().default(null),
});

export type OrderDetails = z.infer<typeof orderDetailsSchema>;
