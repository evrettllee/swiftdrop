import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import type { Database } from '@/database/database.module';
import {
  courierProfiles,
  orderOffers,
  orderStatusHistory,
  payments,
  roles,
  supportTickets,
  users,
  vehicles,
} from '@/database/schema';

const SETTLED_PAYMENT_COLUMNS = {
  paymentId: payments.paymentId,
  status: payments.status,
  paidAt: payments.paidAt,
  refundedAt: payments.refundedAt,
  refundStatus: payments.refundStatus,
  refundInitiatedAt: payments.refundInitiatedAt,
  refundRequiresReview: payments.refundRequiresReview,
  refundFailureCode: payments.refundFailureCode,
};

export function findSettledPayments(db: Database, orderId: number) {
  return db
    .select(SETTLED_PAYMENT_COLUMNS)
    .from(payments)
    .where(
      and(
        eq(payments.orderId, orderId),
        inArray(payments.status, [PAYMENT_STATUS.PAID, PAYMENT_STATUS.REFUNDED]),
      ),
    )
    .orderBy(asc(payments.paymentId));
}

export function findSettledPaymentsByOrderIds(db: Database, orderIds: readonly number[]) {
  return orderIds.length === 0
    ? Promise.resolve([])
    : db
        .select({ orderId: payments.orderId, ...SETTLED_PAYMENT_COLUMNS })
        .from(payments)
        .where(
          and(
            inArray(payments.orderId, [...orderIds]),
            inArray(payments.status, [PAYMENT_STATUS.PAID, PAYMENT_STATUS.REFUNDED]),
          ),
        )
        .orderBy(asc(payments.orderId), asc(payments.paymentId));
}

export function findHistory(db: Database, orderId: number) {
  return db
    .select({
      status: orderStatusHistory.status,
      changedAt: orderStatusHistory.changedAt,
      changedBy: orderStatusHistory.changedBy,
      role: roles.name,
      firstName: users.firstName,
      lastName: users.lastName,
      comment: orderStatusHistory.comment,
    })
    .from(orderStatusHistory)
    .leftJoin(users, eq(users.userId, orderStatusHistory.changedBy))
    .leftJoin(roles, eq(roles.roleId, users.roleId))
    .where(eq(orderStatusHistory.orderId, orderId))
    .orderBy(asc(orderStatusHistory.changedAt), asc(orderStatusHistory.statusHistoryId));
}

export function findOffers(db: Database, orderId: number) {
  return db
    .select({
      round: orderOffers.round,
      courierId: orderOffers.courierId,
      firstName: users.firstName,
      lastName: users.lastName,
      vehicleType: vehicles.type,
      status: orderOffers.status,
      pickupEtaSec: orderOffers.pickupEtaSec,
      offeredAt: orderOffers.offeredAt,
      respondedAt: orderOffers.respondedAt,
    })
    .from(orderOffers)
    .innerJoin(courierProfiles, eq(courierProfiles.courierProfileId, orderOffers.courierId))
    .innerJoin(users, eq(users.userId, courierProfiles.userId))
    .leftJoin(vehicles, eq(vehicles.courierProfileId, orderOffers.courierId))
    .where(eq(orderOffers.orderId, orderId))
    .orderBy(asc(orderOffers.round), asc(orderOffers.offeredAt), asc(orderOffers.offerId));
}

export function findTickets(db: Database, orderId: number) {
  return db
    .select({
      id: supportTickets.ticketId,
      topic: supportTickets.topic,
      subject: supportTickets.subject,
      status: supportTickets.status,
      awaitingStaff: supportTickets.awaitingStaff,
      lastMessageAt: supportTickets.lastMessageAt,
      userId: supportTickets.userId,
    })
    .from(supportTickets)
    .where(eq(supportTickets.orderId, orderId))
    .orderBy(
      desc(supportTickets.awaitingStaff),
      desc(supportTickets.lastMessageAt),
      desc(supportTickets.ticketId),
    );
}

export type SettledPaymentRow = Omit<
  Awaited<ReturnType<typeof findSettledPayments>>[number],
  'refundInitiatedAt'
> & { refundInitiatedAt?: Date | null };
export type HistoryRow = Awaited<ReturnType<typeof findHistory>>[number];
export type OfferRow = Awaited<ReturnType<typeof findOffers>>[number];
export type TicketRow = Awaited<ReturnType<typeof findTickets>>[number];
