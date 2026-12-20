import { z } from 'zod';
import {
  type ClientOrderRoute,
  clientOrderRouteSchema,
  dateSchema,
  http,
  type HttpOptions,
  orderReviewSummarySchema,
  orderStatusSchema,
} from '@/shared/api';
import { syncServerClock } from '@/shared/lib/clock';
import { managerOrderActionsSchema } from './manager-actions-params';
import {
  managerAddressSchema,
  managerOrderPaymentSchema,
  ORDER_ACTOR,
  ORDER_OFFER_STATUS,
  TICKET_AUTHOR,
  TICKET_TOPIC,
  vehicleTypeSchema,
} from './manager-order-params';
import { MANAGER_ORDERS_API_PATHS } from './manager-orders';
import { SUPPORT_TICKET_STATUS } from './support';

export { managerOrderActionsSchema };

export const managerOrderDetailsSchema = z.object({
  id: z.number(),
  status: orderStatusSchema,
  createdAt: dateSchema,
  paidAt: dateSchema.nullable(),
  confirmedAt: dateSchema.nullable(),
  statusChangedAt: dateSchema,
  finishedAt: dateSchema.nullable(),
  estimatedDeliveryAt: dateSchema.nullable(),
  client: z.object({
    id: z.number(),
    name: z.string(),
    avatarUrl: z.string().nullable().default(null),
    phone: z.string().nullable(),
    email: z.string(),
  }),
  courier: z
    .object({
      id: z.number(),
      name: z.string(),
      avatarUrl: z.string().nullable().default(null),
      phone: z.string().nullable(),
      vehicle: z
        .object({
          type: vehicleTypeSchema,
          brand: z.string().nullable(),
          model: z.string().nullable(),
          plate: z.string().nullable(),
        })
        .nullable(),
      ratingAverage: z.number().nullable(),
      ratingCount: z.number(),
    })
    .nullable(),
  recipient: z.object({ name: z.string(), phone: z.string() }),
  route: z.object({ from: managerAddressSchema, to: managerAddressSchema }),
  parcel: z.object({
    weight: z.number(),
    length: z.number(),
    width: z.number(),
    height: z.number(),
    fragile: z.boolean(),
  }),
  pricing: z.object({
    price: z.number(),
    coefficient: z.number(),
    distanceKm: z.number(),
    estimatedMinutes: z.number().nullable(),
    tariffName: z.string(),
  }),
  payment: managerOrderPaymentSchema,
  history: z.array(
    z.object({
      status: orderStatusSchema,
      changedAt: dateSchema,
      actor: z.enum(ORDER_ACTOR),
      actorName: z.string().nullable(),
      comment: z.string().nullable(),
    }),
  ),
  offers: z.array(
    z.object({
      round: z.number(),
      courier: z.object({
        id: z.number(),
        name: z.string(),
        vehicleType: vehicleTypeSchema.nullable(),
      }),
      status: z.enum(ORDER_OFFER_STATUS),
      pickupEtaSec: z.number(),
      offeredAt: dateSchema,
      respondedAt: dateSchema.nullable(),
    }),
  ),
  tickets: z.array(
    z.object({
      id: z.number(),
      topic: z.enum(TICKET_TOPIC),
      subject: z.string().nullable(),
      status: z.enum(SUPPORT_TICKET_STATUS),
      awaitingStaff: z.boolean(),
      lastMessageAt: dateSchema,
      author: z.enum(TICKET_AUTHOR),
    }),
  ),
  actions: managerOrderActionsSchema,
  review: orderReviewSummarySchema.nullable(),
  serverNow: dateSchema,
  confirmationExpiresAt: dateSchema.nullable(),
  autoSearchEndsAt: dateSchema.nullable(),
  assignmentExpiresAt: dateSchema.nullable(),
  actionsExpireAt: dateSchema.nullable(),
  rejectionReason: z.string().nullable(),
});

export type ManagerOrderDetails = z.infer<typeof managerOrderDetailsSchema>;
export type ManagerOrderHistoryEntry = ManagerOrderDetails['history'][number];
export type ManagerOrderOffer = ManagerOrderDetails['offers'][number];
export type ManagerOrderTicket = ManagerOrderDetails['tickets'][number];
export type ManagerOrderCourier = NonNullable<ManagerOrderDetails['courier']>;
export type ManagerOrderActions = ManagerOrderDetails['actions'];

export function managerOrderPath(orderId: number): string {
  return `${MANAGER_ORDERS_API_PATHS.ORDERS}/${orderId}`;
}

export async function getManagerOrder(
  orderId: number,
  options: HttpOptions = {},
): Promise<ManagerOrderDetails> {
  const startedAt = Date.now();
  const details = managerOrderDetailsSchema.parse(
    await http.get(managerOrderPath(orderId), options),
  );
  syncServerClock(details.serverNow, Math.round((startedAt + Date.now()) / 2));

  return details;
}

export async function getManagerOrderRoute(
  orderId: number,
  options: HttpOptions = {},
): Promise<ClientOrderRoute> {
  return clientOrderRouteSchema.parse(
    await http.get(`${managerOrderPath(orderId)}/route`, options),
  );
}
