import { useState } from 'react';
import {
  COUNTDOWN_URGENCY,
  type CountdownUrgency,
  DeadlineCountdown,
  formatDeadlineCountdown,
} from '@/entities/order';
import { ORDER_STATUS, type OrderDetails, type OrderStatus } from '@/shared/api';
import { useDeadlineNow } from '@/shared/lib/clock';
import { STATUS_LINE_TEXTS as TEXTS } from '../config/texts';
import { moderationStatusLine, searchingStatusLine } from '../lib/status-line';

type SearchAnnouncementKey = `${OrderStatus}:${CountdownUrgency | 'expired'}`;

type CountdownMessages = {
  label: string;
  expired: string;
  warning: string;
  critical: string;
};

const SEARCH_MESSAGES: CountdownMessages = {
  label: TEXTS.SEARCH_COUNTDOWN,
  expired: TEXTS.SEARCH_EXPIRED_TITLE,
  warning: TEXTS.SEARCH_WARNING_SR,
  critical: TEXTS.SEARCH_CRITICAL_SR,
};

const MODERATION_MESSAGES: CountdownMessages = {
  label: TEXTS.MODERATION_COUNTDOWN,
  expired: TEXTS.MODERATION_EXPIRED_TITLE,
  warning: TEXTS.MODERATION_WARNING_SR,
  critical: TEXTS.MODERATION_CRITICAL_SR,
};

function announcementTextFor(
  status: OrderStatus,
  title: string,
  urgency: CountdownUrgency,
  isExpired: boolean,
  messages: CountdownMessages,
): { key: SearchAnnouncementKey; text: string } {
  if (isExpired) {
    return { key: `${status}:expired`, text: messages.expired };
  }

  if (urgency === COUNTDOWN_URGENCY.CRITICAL) {
    return { key: `${status}:${urgency}`, text: messages.critical };
  }

  if (urgency === COUNTDOWN_URGENCY.WARNING) {
    return { key: `${status}:${urgency}`, text: messages.warning };
  }

  return { key: `${status}:${urgency}`, text: title };
}

type ClientSearchStatusLineProps = {
  order: OrderDetails;
};

export function ClientSearchStatusLine({ order }: ClientSearchStatusLineProps) {
  const isModeration = order.status === ORDER_STATUS.AWAITING_CONFIRMATION;
  const deadline = isModeration ? order.confirmationExpiresAt : order.assignmentExpiresAt;
  const messages = isModeration ? MODERATION_MESSAGES : SEARCH_MESSAGES;
  const nowMs = useDeadlineNow([deadline, order.autoSearchEndsAt]);
  const line = isModeration
    ? moderationStatusLine(order, nowMs)
    : searchingStatusLine(order, nowMs);
  const countdown = formatDeadlineCountdown(deadline, nowMs, true);
  const next = announcementTextFor(
    order.status,
    line.title,
    countdown?.urgency ?? COUNTDOWN_URGENCY.NORMAL,
    countdown?.isExpired ?? false,
    messages,
  );
  const [announced, setAnnounced] = useState<{ key: SearchAnnouncementKey; text: string }>({
    key: `${order.status}:${COUNTDOWN_URGENCY.NORMAL}`,
    text: '',
  });

  if (announced.key !== next.key) {
    setAnnounced(next);
  }

  return (
    <section className="order-first flex flex-col gap-1 lg:order-none">
      <h2 className="text-heading-sm font-semibold text-pretty tabular-nums">{line.title}</h2>
      {countdown !== null && !countdown.isExpired ? (
        <DeadlineCountdown label={messages.label} view={countdown} />
      ) : null}
      {line.text === null ? null : (
        <p className="text-small text-pretty text-fg-secondary tabular-nums">{line.text}</p>
      )}
      <p aria-live="polite" className="sr-only">
        {announced.text}
      </p>
    </section>
  );
}
