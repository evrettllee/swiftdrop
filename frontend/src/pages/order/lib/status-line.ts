import { type OrderTrackingState } from '@/entities/order';
import { ORDER_STATUS, type OrderDetails, type OrderStatus, PAYMENT_STATUS } from '@/shared/api';
import { MS_PER_MINUTE } from '@/shared/config';
import { formatElapsedFromMs, formatTime } from '@/shared/lib/format';
import { UNPAID_ORDER_TTL_MINUTES } from '../config/payment-return';
import { STATUS_LINE_TEXTS } from '../config/texts';
import { cancellationPaymentNote } from './cancellation-note';
import { minutesUntil } from './minutes';

export const STATUS_LINE_ICON = {
  CLOCK: 'clock',
  FAILURE: 'x-circle',
  OFFLINE: 'wifi-x',
  SUCCESS: 'check-circle',
} as const;

export type StatusLineIcon = (typeof STATUS_LINE_ICON)[keyof typeof STATUS_LINE_ICON];

export type StatusLine = { icon: StatusLineIcon | null; title: string; text: string | null };

export type StatusLineSource = {
  order: OrderDetails;
  payment: { isChecking: boolean; isFailed: boolean };
  tracking: Pick<
    OrderTrackingState,
    'estimatedDeliveryAt' | 'pickupEtaAt' | 'isPositionStale' | 'positionReceivedAt'
  >;
  nowMs: number;
};

const T = STATUS_LINE_TEXTS;

function reachedAt(order: OrderDetails, status: OrderStatus): Date | null {
  return order.history.find((entry) => entry.status === status)?.changedAt ?? null;
}

function paymentLine({ order, payment }: StatusLineSource): StatusLine {
  const deadline = formatTime(
    new Date(order.createdAt.getTime() + UNPAID_ORDER_TTL_MINUTES * MS_PER_MINUTE),
  );

  if (payment.isChecking) {
    return { icon: null, title: T.CHECKING_TITLE, text: T.CHECKING };
  }

  return payment.isFailed
    ? { icon: STATUS_LINE_ICON.FAILURE, title: T.FAILED_TITLE, text: T.failed(deadline) }
    : { icon: STATUS_LINE_ICON.CLOCK, title: T.WAITING_TITLE, text: T.waiting(deadline) };
}

function courierLine({ order, tracking, nowMs }: StatusLineSource): StatusLine {
  if (
    tracking.isPositionStale &&
    tracking.positionReceivedAt !== null &&
    Number.isFinite(tracking.positionReceivedAt) &&
    Number.isFinite(nowMs)
  ) {
    const elapsed = formatElapsedFromMs(Math.max(0, nowMs - tracking.positionReceivedAt));

    if (elapsed !== null) {
      return {
        icon: STATUS_LINE_ICON.OFFLINE,
        title: STATUS_LINE_TEXTS.OFFLINE_TITLE,
        text: STATUS_LINE_TEXTS.offline(elapsed.compactLowercase),
      };
    }
  }

  const deliveryAt = tracking.estimatedDeliveryAt ?? order.estimatedDeliveryAt;
  const deliveryBy = deliveryAt === null ? null : T.deliveryBy(formatTime(deliveryAt));

  if (order.status !== ORDER_STATUS.COURIER_ASSIGNED) {
    const title =
      deliveryAt === null ? T.CARRYING : T.deliveryIn(minutesUntil(deliveryAt.getTime(), nowMs));

    return { icon: null, title, text: deliveryBy };
  }

  if (tracking.pickupEtaAt !== null) {
    const minutes = minutesUntil(tracking.pickupEtaAt.getTime(), nowMs);

    return { icon: null, title: T.pickupIn(minutes), text: deliveryBy };
  }

  return { icon: null, title: deliveryBy ?? T.HEADING_TO_PICKUP, text: null };
}

function cancelledLine(order: OrderDetails): StatusLine {
  const paymentNote = cancellationPaymentNote(order);
  const text =
    order.cancelReason !== null && order.cancelReason !== ''
      ? `${order.cancelReason} ${paymentNote}`
      : paymentNote;

  return { icon: STATUS_LINE_ICON.FAILURE, title: T.CANCELLED_TITLE, text };
}

function finishedLine(order: OrderDetails): StatusLine {
  if (order.status === ORDER_STATUS.DELIVERED) {
    const deliveredAt = reachedAt(order, ORDER_STATUS.DELIVERED);

    return {
      icon: STATUS_LINE_ICON.SUCCESS,
      title: deliveredAt === null ? T.DELIVERED : T.deliveredAt(formatTime(deliveredAt)),
      text: T.recipient(order.recipient.name),
    };
  }

  if (order.status === ORDER_STATUS.CANCELLED) {
    return cancelledLine(order);
  }

  const hasPaidOrRefunded =
    order.payment?.status === PAYMENT_STATUS.PAID ||
    order.payment?.status === PAYMENT_STATUS.REFUNDED;
  const paymentNote = hasPaidOrRefunded ? cancellationPaymentNote(order) : null;
  const reasonText =
    order.rejectionReason !== null && order.rejectionReason !== '' ? order.rejectionReason : null;
  const text = [reasonText, paymentNote].filter((part) => part !== null).join(' ');

  return {
    icon: STATUS_LINE_ICON.FAILURE,
    title: T.REJECTED_TITLE,
    text: text === '' ? null : text,
  };
}

export function moderationStatusLine(order: OrderDetails, nowMs: number): StatusLine {
  if (order.confirmationExpiresAt === null) {
    return { icon: null, title: T.MODERATION_TITLE, text: T.MODERATION_TEXT };
  }

  if (nowMs >= order.confirmationExpiresAt.getTime()) {
    return { icon: null, title: T.MODERATION_EXPIRED_TITLE, text: T.MODERATION_EXPIRED_TEXT };
  }

  return { icon: null, title: T.MODERATION_TITLE, text: T.MODERATION_EXPIRING };
}

export function searchingStatusLine(order: OrderDetails, nowMs: number): StatusLine {
  const isManualPhase =
    order.status === ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT ||
    (order.autoSearchEndsAt !== null && nowMs >= order.autoSearchEndsAt.getTime());
  const activeTitle = isManualPhase ? T.MANUAL_TITLE : T.CONFIRMED_TITLE;

  if (order.assignmentExpiresAt === null) {
    return { icon: null, title: activeTitle, text: T.SEARCHING };
  }

  if (nowMs >= order.assignmentExpiresAt.getTime()) {
    return { icon: null, title: T.SEARCH_EXPIRED_TITLE, text: T.SEARCH_EXPIRED_TEXT };
  }

  return {
    icon: null,
    title: activeTitle,
    text: isManualPhase ? T.MANUAL_EXPIRING : T.SEARCH_EXPIRING,
  };
}

export function getStatusLine(source: StatusLineSource): StatusLine {
  switch (source.order.status) {
    case ORDER_STATUS.PENDING:
      return paymentLine(source);
    case ORDER_STATUS.AWAITING_CONFIRMATION:
      return moderationStatusLine(source.order, source.nowMs);
    case ORDER_STATUS.CONFIRMED:
    case ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT:
      return searchingStatusLine(source.order, source.nowMs);
    case ORDER_STATUS.COURIER_ASSIGNED:
    case ORDER_STATUS.PICKED_UP:
    case ORDER_STATUS.IN_TRANSIT:
      return courierLine(source);
    default:
      return finishedLine(source.order);
  }
}
