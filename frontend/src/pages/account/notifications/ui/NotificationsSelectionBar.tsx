import type { ReactNode } from 'react';
import { NOTIFICATION_TEXTS, useNotificationStore } from '@/entities/notification';
import { Button } from '@/shared/ui/button';
import { Checkbox } from '@/shared/ui/checkbox';

export function NotificationsSelectionBar(): ReactNode {
  const isSelectionMode = useNotificationStore((state) => state.isSelectionMode);
  const items = useNotificationStore((state) => state.items);
  const selectedIds = useNotificationStore((state) => state.selectedIds);
  const isSubmitting = useNotificationStore((state) => state.isMarkingSelectedRead);
  const isBusyAll = useNotificationStore((state) => state.isMarkingAllRead);

  if (!isSelectionMode || items.length === 0) {
    return null;
  }

  const selectedSet = new Set(selectedIds);
  const allDisplayedSelected = items.every((item) => selectedSet.has(item.notificationId));

  return (
    <div
      role="region"
      aria-label={NOTIFICATION_TEXTS.SELECTION_BAR_LABEL}
      className="flex flex-col gap-3 rounded-xl border border-border bg-surface px-4 py-3 shadow-sm lg:flex-row lg:items-center lg:justify-between"
    >
      <div className="flex flex-wrap items-center gap-4">
        <Checkbox
          label={
            allDisplayedSelected
              ? NOTIFICATION_TEXTS.CLEAR_SELECTION
              : NOTIFICATION_TEXTS.SELECT_ALL_LOADED
          }
          checked={allDisplayedSelected}
          disabled={isSubmitting}
          onChange={() => useNotificationStore.getState().selectAllDisplayed()}
        />
        <span className="text-small font-medium text-fg-secondary tabular-nums">
          {NOTIFICATION_TEXTS.formatSelectedCount(selectedIds.length)}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="primary"
          disabled={selectedIds.length === 0 || isBusyAll}
          loading={isSubmitting}
          onClick={() => void useNotificationStore.getState().markSelectedRead()}
        >
          {isSubmitting
            ? NOTIFICATION_TEXTS.MARKING_SELECTED_READ
            : NOTIFICATION_TEXTS.MARK_SELECTED_READ}
        </Button>
        <Button
          variant="text"
          disabled={isSubmitting}
          onClick={() => useNotificationStore.getState().toggleSelectionMode()}
        >
          {NOTIFICATION_TEXTS.SELECT_MODE_EXIT}
        </Button>
      </div>
    </div>
  );
}
