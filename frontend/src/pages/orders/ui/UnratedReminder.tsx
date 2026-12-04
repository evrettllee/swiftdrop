import { StarIcon, XIcon } from '@phosphor-icons/react';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import { IconButton } from '@/shared/ui/icon-button';
import { Tooltip } from '@/shared/ui/tooltip';
import { ORDERS_TEXTS } from '../config/texts';

type UnratedReminderProps = {
  count: number;
  onShow: () => void;
  onDismiss: () => void;
};

export function UnratedReminder({ count, onShow, onDismiss }: UnratedReminderProps) {
  return (
    <div
      role="status"
      className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface-muted px-4 py-2 text-small"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <StarIcon
          size={ICON_SIZE.SMALL}
          weight={ICON_WEIGHT}
          aria-hidden="true"
          className="shrink-0 text-star"
        />
        <span className="text-pretty text-fg">{ORDERS_TEXTS.unratedReminder(count)}</span>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button variant="text" size="compact" onClick={onShow}>
          {ORDERS_TEXTS.UNRATED_REMINDER_SHOW}
        </Button>
        <Tooltip content={ORDERS_TEXTS.UNRATED_REMINDER_DISMISS}>
          <IconButton
            aria-label={ORDERS_TEXTS.UNRATED_REMINDER_DISMISS}
            onClick={onDismiss}
            className="-me-2 text-fg-secondary hover:text-fg"
          >
            <XIcon size={ICON_SIZE.SMALL} weight={ICON_WEIGHT} aria-hidden="true" />
          </IconButton>
        </Tooltip>
      </div>
    </div>
  );
}
