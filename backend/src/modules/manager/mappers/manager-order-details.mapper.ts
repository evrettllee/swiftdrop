import { type CourierRatingSummary, EMPTY_COURIER_RATING } from '@/common/database/courier-ratings';
import type { OrderReviewSummary } from '@/common/database/order-review';
import {
  activeAssignmentExpiresAt,
  activeAutoSearchEndsAt,
  activeModerationExpiresAt,
} from '@/common/utils/order-assignment-deadline';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { fullPersonName } from '@/common/utils/person-name';
import { staffName } from '@/modules/support/mappers/support.mapper';
import type { MessageViewer } from '@/modules/support/types/support.types';
import { ORDER_ACTOR } from '../constants/manager-orders.constants';
import type {
  ManagerOrderDetails,
  ManagerOrderHistoryEntry,
  ManagerOrderTicket,
} from '../dto/manager-order-details.dto';
import type {
  HistoryRow,
  OfferRow,
  SettledPaymentRow,
  TicketRow,
} from '../utils/manager-order-related-queries';
import type { OrderDetailsRow } from '../utils/manager-order-row-query';
import { isConfirmPaymentBlocked, toPayment } from '../utils/order-detail-payment';
import { nextActionsChangeAt, toActions, toActor } from '../utils/order-detail-rules';

export type ManagerOrderDetailsRows = {
  order: OrderDetailsRow;
  payments: readonly SettledPaymentRow[];
  history: readonly HistoryRow[];
  offers: readonly OfferRow[];
  tickets: readonly TicketRow[];
  courierRating: CourierRatingSummary;
  review: OrderReviewSummary | null;
};

type PersonName = { firstName: string; lastName: string };

const STAFF_VIEWER: MessageViewer = 'staff';

function fullName({ firstName, lastName }: PersonName): string {
  return fullPersonName(firstName, lastName);
}

function toHistoryEntry(row: HistoryRow): ManagerOrderHistoryEntry {
  const { status, changedAt, changedBy, role, firstName, lastName, comment } = row;
  const actor = toActor(changedBy, role);
  const actorName =
    actor === ORDER_ACTOR.STAFF && firstName !== null && lastName !== null
      ? staffName(firstName, lastName, STAFF_VIEWER)
      : null;

  return { status, changedAt, actor, actorName, comment };
}

function toTicket({ userId, ...ticket }: TicketRow, clientId: number): ManagerOrderTicket {
  return { ...ticket, author: userId === clientId ? ORDER_ACTOR.CLIENT : ORDER_ACTOR.COURIER };
}

function toCourier(
  order: OrderDetailsRow,
  courierRating: CourierRatingSummary = EMPTY_COURIER_RATING,
): ManagerOrderDetails['courier'] {
  const { courierId, courier, vehicle } = order;

  return courierId === null || courier === null
    ? null
    : {
        id: courierId,
        name: fullName(courier),
        phone: courier.phone,
        vehicle,
        ratingAverage: courierRating.ratingAverage,
        ratingCount: courierRating.ratingCount,
      };
}

function toOffer({ courierId, vehicleType, ...offer }: OfferRow) {
  return {
    round: offer.round,
    courier: { id: courierId, name: fullName(offer), vehicleType },
    status: offer.status,
    pickupEtaSec: offer.pickupEtaSec,
    offeredAt: offer.offeredAt,
    respondedAt: offer.respondedAt,
  };
}

export function toManagerOrderDetails(
  rows: ManagerOrderDetailsRows,
  now: Date = new Date(),
): ManagerOrderDetails {
  const { order } = rows;
  const { client } = order;
  const payment = toPayment(rows.payments, order.settledPaymentId, order.paidAt);

  return {
    id: order.orderId,
    status: order.status,
    createdAt: order.createdAt,
    paidAt: order.paidAt,
    confirmedAt: order.confirmedAt,
    statusChangedAt: order.statusChangedAt,
    finishedAt: order.finishedAt,
    estimatedDeliveryAt: order.estimatedDeliveryAt,
    client: { id: client.id, name: fullName(client), phone: client.phone, email: client.email },
    courier: toCourier(order, rows.courierRating),
    recipient: order.recipient,
    route: { from: order.pickup, to: order.delivery },
    parcel: order.parcel,
    pricing: {
      price: Number(order.price),
      coefficient: order.coefficient,
      distanceKm: order.distanceKm,
      estimatedMinutes: order.estimatedMinutes,
      tariffName: order.tariffName,
    },
    payment,
    history: rows.history.map(toHistoryEntry),
    offers: rows.offers.map(toOffer),
    tickets: rows.tickets.map((ticket) => toTicket(ticket, client.id)),
    review: rows.review,
    actions: toActions(
      order.status,
      order.paidAt,
      order.confirmedAt,
      now,
      isConfirmPaymentBlocked(rows.payments, order.settledPaymentId, order.paidAt),
    ),
    serverNow: now,
    confirmationExpiresAt: activeModerationExpiresAt(order.status, order.paidAt),
    autoSearchEndsAt: activeAutoSearchEndsAt(order.status, order.paidAt, order.confirmedAt),
    assignmentExpiresAt: activeAssignmentExpiresAt(order.status, order.paidAt),
    actionsExpireAt: nextActionsChangeAt(order.status, order.paidAt, order.confirmedAt, now),
    rejectionReason:
      rows.history.findLast((entry) => entry.status === ORDER_STATUS.REJECTED)?.comment ?? null,
  };
}
