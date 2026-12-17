import { WarningCircleIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import {
  COUNTDOWN_URGENCY,
  type CountdownUrgency,
  DeadlineCountdown,
  formatDeadlineCountdown,
} from '@/entities/order';
import { ORDER_STATUS, type OrderStatus } from '@/shared/api';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { useDeadlineNow } from '@/shared/lib/clock';
import type { ManagerOrderDetails } from '@/shared/staff-api';
import { STATUS_LINE_TEXTS as TEXTS } from '../config/texts';
import { getStatusLine, STATUS_LINE_TONE } from '../lib/status-line';

type ManagerAnnouncementKey = `${OrderStatus}:${CountdownUrgency | 'expired'}`;

function announcementFor(
  status: OrderStatus,
  title: string,
  urgency: CountdownUrgency,
  isExpired: boolean,
  isModeration: boolean,
): { key: ManagerAnnouncementKey; text: string } {
  if (isExpired) {
    return {
      key: `${status}:expired`,
      text: isModeration ? TEXTS.MODERATION_EXPIRED_TITLE : TEXTS.SEARCH_EXPIRED_TITLE,
    };
  }

  if (urgency === COUNTDOWN_URGENCY.CRITICAL) {
    return {
      key: `${status}:${urgency}`,
      text: isModeration ? TEXTS.MODERATION_CRITICAL_SR : TEXTS.SEARCH_CRITICAL_SR,
    };
  }

  if (urgency === COUNTDOWN_URGENCY.WARNING) {
    return {
      key: `${status}:${urgency}`,
      text: isModeration ? TEXTS.MODERATION_WARNING_SR : TEXTS.SEARCH_WARNING_SR,
    };
  }

  return { key: `${status}:${urgency}`, text: title };
}

type ManagerSearchStatusLineProps = {
  order: ManagerOrderDetails;
  className?: string;
};

export function ManagerSearchStatusLine({ order, className = '' }: ManagerSearchStatusLineProps) {
  const isModeration = order.status === ORDER_STATUS.AWAITING_CONFIRMATION;
  const nowMs = useDeadlineNow([
    order.confirmationExpiresAt,
    order.autoSearchEndsAt,
    order.assignmentExpiresAt,
  ]);
  const line = getStatusLine({ order, pickupEtaAt: null, nowMs });
  const moderationView = isModeration
    ? formatDeadlineCountdown(order.confirmationExpiresAt, nowMs, true)
    : null;
  const autoView = formatDeadlineCountdown(order.autoSearchEndsAt, nowMs, false);
  const cancelView = formatDeadlineCountdown(order.assignmentExpiresAt, nowMs, true);
  const isExpired = isModeration
    ? (moderationView?.isExpired ?? false)
    : (cancelView?.isExpired ?? false);
  const showModeration = isModeration && moderationView !== null && !isExpired;
  const showAuto =
    order.status === ORDER_STATUS.CONFIRMED &&
    autoView !== null &&
    !autoView.isExpired &&
    !isExpired;
  const showCancel = !isModeration && cancelView !== null && !isExpired;
  const urgency =
    (isModeration ? moderationView?.urgency : cancelView?.urgency) ?? COUNTDOWN_URGENCY.NORMAL;
  const next = announcementFor(order.status, line.title, urgency, isExpired, isModeration);
  const [announced, setAnnounced] = useState<{ key: ManagerAnnouncementKey; text: string }>({
    key: `${order.status}:${COUNTDOWN_URGENCY.NORMAL}`,
    text: '',
  });

  if (announced.key !== next.key) {
    setAnnounced(next);
  }

  return (
    <section className={`flex flex-col gap-1 ${className}`}>
      <div className="flex items-start gap-2">
        {line.tone === STATUS_LINE_TONE.WARNING ? (
          <WarningCircleIcon
            size={ICON_SIZE.MEDIUM}
            weight={ICON_WEIGHT}
            aria-hidden="true"
            className="mt-0.5 shrink-0 text-warning"
          />
        ) : null}
        <h2 className="text-heading-sm font-semibold text-balance tabular-nums">{line.title}</h2>
      </div>
      {showModeration && moderationView !== null ? (
        <DeadlineCountdown label={TEXTS.MODERATION_COUNTDOWN} view={moderationView} />
      ) : null}
      {showAuto ? <DeadlineCountdown label={TEXTS.AUTO_SEARCH_COUNTDOWN} view={autoView} /> : null}
      {showCancel ? <DeadlineCountdown label={TEXTS.CANCEL_COUNTDOWN} view={cancelView} /> : null}
      {line.text === null ? null : (
        <p className="text-small text-pretty text-fg-secondary tabular-nums">{line.text}</p>
      )}
      <p aria-live="polite" className="sr-only">
        {announced.text}
      </p>
    </section>
  );
}
