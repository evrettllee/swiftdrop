import { cancelledLine, deliveredLine } from '@/entities/order';
import { ORDER_STATUS } from '@/shared/api';
import {
  elapsedMsBetween,
  formatCount,
  formatElapsedFromMs,
  formatTime,
  pluralize,
} from '@/shared/lib/format';
import {
  ORDER_ACTOR,
  ORDER_OFFER_STATUS,
  type ManagerOrderDetails,
  type ManagerOrderHistoryEntry,
} from '@/shared/staff-api';
import { COURIERS_DATIVE, STATUS_LINE_TEXTS as TEXTS } from '../config/texts';
import { actorName } from './progress';
import { minutesUntil } from './minutes';

export const STATUS_LINE_TONE = {
  NONE: 'none',
  WARNING: 'warning',
  SUCCESS: 'success',
  DANGER: 'danger',
} as const;

export type StatusLineTone = (typeof STATUS_LINE_TONE)[keyof typeof STATUS_LINE_TONE];

export type StatusLine = {
  tone: StatusLineTone;
  title: string;
  text: string | null;
};

export type StatusLineSource = {
  order: ManagerOrderDetails;
  pickupEtaAt: Date | null;
  nowMs: number;
};

function endSentence(text: string): string {
  return text.endsWith('.') ? text : `${text}.`;
}

function joinText(parts: readonly (string | null)[]): string | null {
  const text = parts.filter((part) => part !== null).join(' ');

  return text === '' ? null : text;
}

function lastEntryOf(order: ManagerOrderDetails): ManagerOrderHistoryEntry | null {
  return order.history.findLast((entry) => entry.status === order.status) ?? null;
}

function offeredCouriers(order: ManagerOrderDetails): number {
  return new Set(order.offers.map((offer) => offer.courier.id)).size;
}

function couriersText(order: ManagerOrderDetails, line: typeof TEXTS.offeredTo): string | null {
  const count = offeredCouriers(order);

  return count === 0 ? null : line(formatCount(count), pluralize(count, COURIERS_DATIVE));
}

function deliveryBy(order: ManagerOrderDetails): string | null {
  return order.estimatedDeliveryAt === null
    ? null
    : TEXTS.deliveryBy(formatTime(order.estimatedDeliveryAt));
}

function assignmentText(order: ManagerOrderDetails): string | null {
  const assigned = order.history.filter((entry) => entry.status === ORDER_STATUS.COURIER_ASSIGNED);
  const last = assigned.at(-1);

  if (last === undefined) {
    return null;
  }

  const time = formatTime(last.changedAt);

  if (last.actor !== ORDER_ACTOR.STAFF) {
    return TEXTS.acceptedAt(time);
  }

  return endSentence(
    assigned.length > 1
      ? TEXTS.reassignedByStaff(time, actorName(last))
      : TEXTS.assignedByStaff(time, actorName(last)),
  );
}

function cancelText(entry: ManagerOrderHistoryEntry | null, fallback: Date): string {
  const head = endSentence(cancelledLine(entry, fallback, entry === null ? '' : actorName(entry)));

  return entry === null || entry.comment === null || entry.comment === ''
    ? head
    : `${head} ${TEXTS.reason(entry.comment)}`;
}

function activeLine({ order, pickupEtaAt, nowMs }: StatusLineSource): StatusLine {
  if (order.status === ORDER_STATUS.COURIER_ASSIGNED) {
    return {
      tone: STATUS_LINE_TONE.NONE,
      title:
        pickupEtaAt === null
          ? TEXTS.HEADING_TO_PICKUP
          : TEXTS.pickupIn(minutesUntil(pickupEtaAt, nowMs)),
      text: joinText([assignmentText(order), deliveryBy(order)]),
    };
  }

  return { tone: STATUS_LINE_TONE.NONE, title: TEXTS.CARRYING, text: deliveryBy(order) };
}

function searchingLine(order: ManagerOrderDetails, nowMs: number): StatusLine {
  if (order.assignmentExpiresAt !== null && nowMs >= order.assignmentExpiresAt.getTime()) {
    return {
      tone: STATUS_LINE_TONE.WARNING,
      title: TEXTS.SEARCH_EXPIRED_TITLE,
      text: TEXTS.SEARCH_EXPIRED_TEXT,
    };
  }

  if (order.status === ORDER_STATUS.CONFIRMED) {
    const pendingOffer = order.offers.find((offer) => offer.status === ORDER_OFFER_STATUS.PENDING);

    return {
      tone: STATUS_LINE_TONE.NONE,
      title: TEXTS.SEARCHING_TITLE,
      text: joinText([
        couriersText(order, TEXTS.offeredTo) ?? TEXTS.SEARCHING,
        pendingOffer === undefined ? null : TEXTS.activeOffer(pendingOffer.courier.name),
      ]),
    };
  }

  const waitText =
    formatElapsedFromMs(elapsedMsBetween(order.statusChangedAt, nowMs))?.compactLowercase ?? '';

  return {
    tone: STATUS_LINE_TONE.WARNING,
    title: TEXTS.AWAITING_TITLE,
    text: joinText([
      couriersText(order, TEXTS.offeredNobody) ?? TEXTS.NO_OFFERS,
      waitText === '' ? null : TEXTS.waiting(waitText),
    ]),
  };
}

export function getStatusLine(source: StatusLineSource): StatusLine {
  const { order } = source;

  switch (order.status) {
    case ORDER_STATUS.PENDING:
      return { tone: STATUS_LINE_TONE.WARNING, title: TEXTS.PENDING_TITLE, text: TEXTS.PENDING };
    case ORDER_STATUS.CONFIRMED:
    case ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT:
      return searchingLine(order, source.nowMs);
    case ORDER_STATUS.DELIVERED:
      return {
        tone: STATUS_LINE_TONE.SUCCESS,
        title: deliveredLine(order.finishedAt ?? order.statusChangedAt),
        text: TEXTS.recipient(order.recipient.name),
      };
    case ORDER_STATUS.CANCELLED:
    case ORDER_STATUS.REJECTED:
      return {
        tone: STATUS_LINE_TONE.DANGER,
        title:
          order.status === ORDER_STATUS.CANCELLED ? TEXTS.CANCELLED_TITLE : TEXTS.REJECTED_TITLE,
        text: cancelText(lastEntryOf(order), order.statusChangedAt),
      };
    default:
      return activeLine(source);
  }
}
