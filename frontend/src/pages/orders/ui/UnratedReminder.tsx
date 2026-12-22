import { StarIcon, XIcon } from '@phosphor-icons/react';
import { formatOrderNumber } from '@/entities/order';
import { ORDER_REVIEW_TEXTS } from '@/features/order-review';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import { IconButton } from '@/shared/ui/icon-button';
import { Tooltip } from '@/shared/ui/tooltip';
import { ORDERS_TEXTS } from '../config/texts';
import type { OrdersReminderState } from '../lib/orders-reminder';

type UnratedReminderProps = {
  state: Exclude<OrdersReminderState, { kind: 'none' }>;
  onRateOrder: (orderId: number) => void;
  onDismissOrder: (orderId: number) => void;
  onShow: () => void;
  onDismissAggregate: () => void;
};

function CloseReminderButton({
  label,
  className = '',
  onClick,
}: {
  label: string;
  className?: string;
  onClick: () => void;
}) {
  return (
    <Tooltip content={label}>
      <IconButton
        aria-label={label}
        onClick={onClick}
        className={`-me-2 shrink-0 text-fg-secondary hover:text-fg ${className}`.trim()}
      >
        <XIcon size={ICON_SIZE.SMALL} weight={ICON_WEIGHT} aria-hidden="true" />
      </IconButton>
    </Tooltip>
  );
}

function SingleOrderReminder({
  orderId,
  onRate,
  onDismiss,
}: {
  orderId: number;
  onRate: () => void;
  onDismiss: () => void;
}) {
  const title = ORDER_REVIEW_TEXTS.promptTitle(formatOrderNumber(orderId));

  return (
    <aside
      role="status"
      aria-label={title}
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface-muted px-4 py-3 lg:flex-row lg:items-center lg:justify-between"
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5 lg:items-center">
        <StarIcon
          size={ICON_SIZE.MEDIUM}
          weight={ICON_WEIGHT}
          aria-hidden="true"
          className="mt-0.5 shrink-0 text-star lg:mt-0"
        />
        <div className="min-w-0 flex-1">
          <p className="text-body font-semibold text-fg">{title}</p>
          <p className="text-small text-pretty text-fg-secondary">
            {ORDER_REVIEW_TEXTS.PROMPT_TEXT}
          </p>
        </div>
        <CloseReminderButton
          label={ORDER_REVIEW_TEXTS.PROMPT_CLOSE}
          className="-mt-1 lg:hidden"
          onClick={onDismiss}
        />
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2 lg:shrink-0">
        <Button variant="text" size="compact" onClick={onDismiss} className="shrink-0">
          {ORDER_REVIEW_TEXTS.PROMPT_DISMISS}
        </Button>
        <Button size="compact" onClick={onRate} className="min-w-0 flex-1 lg:flex-initial">
          {ORDER_REVIEW_TEXTS.RATE_ACTION}
        </Button>
        <CloseReminderButton
          label={ORDER_REVIEW_TEXTS.PROMPT_CLOSE}
          className="hidden lg:inline-flex"
          onClick={onDismiss}
        />
      </div>
    </aside>
  );
}

export function UnratedReminder({
  state,
  onRateOrder,
  onDismissOrder,
  onShow,
  onDismissAggregate,
}: UnratedReminderProps) {
  if (state.kind === 'single') {
    return (
      <SingleOrderReminder
        orderId={state.orderId}
        onRate={() => onRateOrder(state.orderId)}
        onDismiss={() => onDismissOrder(state.orderId)}
      />
    );
  }

  return (
    <div
      role="status"
      className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface-muted px-4 py-2 text-small"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <StarIcon
          size={ICON_SIZE.MEDIUM}
          weight={ICON_WEIGHT}
          aria-hidden="true"
          className="shrink-0 text-star"
        />
        <span className="text-pretty text-fg">{ORDERS_TEXTS.unratedReminder(state.count)}</span>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button variant="text" size="compact" onClick={onShow}>
          {ORDERS_TEXTS.UNRATED_REMINDER_SHOW}
        </Button>
        <CloseReminderButton
          label={ORDERS_TEXTS.UNRATED_REMINDER_DISMISS}
          onClick={onDismissAggregate}
        />
      </div>
    </div>
  );
}
