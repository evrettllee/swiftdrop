import { useState } from 'react';
import {
  COUNTDOWN_URGENCY,
  type CountdownUrgency,
  DeadlineCountdown,
  formatDeadlineCountdown,
} from '@/entities/order';
import type { OrderDetails, OrderStatus } from '@/shared/api';
import { useDeadlineNow } from '@/shared/lib/clock';
import { STATUS_LINE_TEXTS as TEXTS } from '../config/texts';
import { searchingStatusLine } from '../lib/status-line';

type SearchAnnouncementKey = `${OrderStatus}:${CountdownUrgency | 'expired'}`;

function announcementTextFor(
  status: OrderStatus,
  title: string,
  urgency: CountdownUrgency,
  isExpired: boolean,
): { key: SearchAnnouncementKey; text: string } {
  if (isExpired) {
    return { key: `${status}:expired`, text: TEXTS.SEARCH_EXPIRED_TITLE };
  }

  if (urgency === COUNTDOWN_URGENCY.CRITICAL) {
    return { key: `${status}:${urgency}`, text: TEXTS.SEARCH_CRITICAL_SR };
  }

  if (urgency === COUNTDOWN_URGENCY.WARNING) {
    return { key: `${status}:${urgency}`, text: TEXTS.SEARCH_WARNING_SR };
  }

  return { key: `${status}:${urgency}`, text: title };
}

type ClientSearchStatusLineProps = {
  order: OrderDetails;
};

export function ClientSearchStatusLine({ order }: ClientSearchStatusLineProps) {
  const nowMs = useDeadlineNow([order.assignmentExpiresAt]);
  const line = searchingStatusLine(order, nowMs);
  const countdown = formatDeadlineCountdown(order.assignmentExpiresAt, nowMs, true);
  const next = announcementTextFor(
    order.status,
    line.title,
    countdown?.urgency ?? COUNTDOWN_URGENCY.NORMAL,
    countdown?.isExpired ?? false,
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
        <DeadlineCountdown label={TEXTS.SEARCH_COUNTDOWN} view={countdown} />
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
