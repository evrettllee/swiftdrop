import { z } from 'zod';
import { dateSchema, paymentRefundStatusSchema, VEHICLE_TYPE } from '@/shared/api';
import { PAYMENT_STATE } from './manager-orders-params';

export const ORDER_ACTOR = {
  CLIENT: 'client',
  COURIER: 'courier',
  STAFF: 'staff',
  SYSTEM: 'system',
} as const;

export type OrderActor = (typeof ORDER_ACTOR)[keyof typeof ORDER_ACTOR];

export const ORDER_OFFER_STATUS = {
  PENDING: 'pending',
  ACCEPTED: 'accepted',
  DECLINED: 'declined',
  EXPIRED: 'expired',
  REVOKED: 'revoked',
} as const;

export type OrderOfferStatus = (typeof ORDER_OFFER_STATUS)[keyof typeof ORDER_OFFER_STATUS];

export const TICKET_TOPIC = {
  ORDER_PROBLEM: 'order_problem',
  PAYMENT: 'payment',
  ACCOUNT: 'account',
  CLIENT_UNREACHABLE: 'client_unreachable',
  APP: 'app',
  OTHER: 'other',
} as const;

export type TicketTopic = (typeof TICKET_TOPIC)[keyof typeof TICKET_TOPIC];

export const TICKET_AUTHOR = {
  CLIENT: ORDER_ACTOR.CLIENT,
  COURIER: ORDER_ACTOR.COURIER,
} as const;

export const vehicleTypeSchema = z.enum(VEHICLE_TYPE);

export const managerAddressSchema = z.object({
  city: z.string(),
  street: z.string(),
  house: z.string(),
  apartment: z.string().nullable(),
  latitude: z.number(),
  longitude: z.number(),
});

export const managerOrderPaymentSchema = z.object({
  state: z.enum(PAYMENT_STATE),
  paidAt: dateSchema.nullable(),
  refundedAt: dateSchema.nullable(),
  refundStatus: paymentRefundStatusSchema.nullable().default(null),
  refundRequiresReview: z.boolean().default(false),
  refundFailureCode: z.string().nullable().default(null),
});
