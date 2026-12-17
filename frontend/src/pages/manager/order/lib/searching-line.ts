import { ORDER_STATUS } from '@/shared/api';
import { elapsedMsBetween, formatCount, formatElapsedFromMs, pluralize } from '@/shared/lib/format';
import { ORDER_OFFER_STATUS, type ManagerOrderDetails } from '@/shared/staff-api';
import { COURIERS_DATIVE, STATUS_LINE_TEXTS as TEXTS } from '../config/texts';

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

function joinText(parts: readonly (string | null)[]): string | null {
  const text = parts.filter((part) => part !== null).join(' ');

  return text === '' ? null : text;
}

function offeredCouriers(order: ManagerOrderDetails): number {
  return new Set(order.offers.map((offer) => offer.courier.id)).size;
}

function couriersText(order: ManagerOrderDetails, line: typeof TEXTS.offeredTo): string | null {
  const count = offeredCouriers(order);

  return count === 0 ? null : line(formatCount(count), pluralize(count, COURIERS_DATIVE));
}

export function moderationLine(order: ManagerOrderDetails, nowMs: number): StatusLine {
  if (order.confirmationExpiresAt !== null && nowMs >= order.confirmationExpiresAt.getTime()) {
    return {
      tone: STATUS_LINE_TONE.WARNING,
      title: TEXTS.MODERATION_EXPIRED_TITLE,
      text: TEXTS.SEARCH_EXPIRED_TEXT,
    };
  }

  return {
    tone: STATUS_LINE_TONE.WARNING,
    title: TEXTS.MODERATION_TITLE,
    text: TEXTS.MODERATION_TEXT,
  };
}

export function searchingLine(order: ManagerOrderDetails, nowMs: number): StatusLine {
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
