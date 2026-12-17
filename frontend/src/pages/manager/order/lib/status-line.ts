import { cancelledLine, deliveredLine, rejectedLine } from '@/entities/order';
import { ORDER_STATUS } from '@/shared/api';
import { formatTime } from '@/shared/lib/format';
import {
  ORDER_ACTOR,
  type ManagerOrderDetails,
  type ManagerOrderHistoryEntry,
} from '@/shared/staff-api';
import { STATUS_LINE_TEXTS as TEXTS } from '../config/texts';
import { minutesUntil } from './minutes';
import { actorName } from './progress';
import {
  moderationLine,
  searchingLine,
  STATUS_LINE_TONE,
  type StatusLine,
  type StatusLineTone,
} from './searching-line';

export { STATUS_LINE_TONE, type StatusLine, type StatusLineTone };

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

function terminationText(
  order: ManagerOrderDetails,
  entry: ManagerOrderHistoryEntry | null,
  fallback: Date,
): string {
  const staff = entry === null ? '' : actorName(entry);
  const head = endSentence(
    order.status === ORDER_STATUS.REJECTED
      ? rejectedLine(entry, fallback, staff)
      : cancelledLine(entry, fallback, staff),
  );
  const reason =
    entry?.comment !== undefined && entry.comment !== null && entry.comment !== ''
      ? entry.comment
      : order.status === ORDER_STATUS.REJECTED
        ? order.rejectionReason
        : null;

  return reason === null || reason === '' ? head : `${head} ${TEXTS.reason(reason)}`;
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

export function getStatusLine(source: StatusLineSource): StatusLine {
  const { order } = source;

  switch (order.status) {
    case ORDER_STATUS.PENDING:
      return { tone: STATUS_LINE_TONE.WARNING, title: TEXTS.PENDING_TITLE, text: TEXTS.PENDING };
    case ORDER_STATUS.AWAITING_CONFIRMATION:
      return moderationLine(order, source.nowMs);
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
        text: terminationText(order, lastEntryOf(order), order.statusChangedAt),
      };
    default:
      return activeLine(source);
  }
}
