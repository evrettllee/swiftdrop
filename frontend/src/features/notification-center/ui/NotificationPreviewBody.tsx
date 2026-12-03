import { BellIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import {
  NOTIFICATION_LOAD_STATUS,
  NOTIFICATION_TEXTS,
  useNotificationStore,
} from '@/entities/notification';
import type { NotificationItem } from '@/shared/api';
import { ICON_SIZE, ICON_WEIGHT, UI_TEXTS } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { Skeleton } from '@/shared/ui/skeleton';
import { NotificationListItem } from './NotificationListItem';

const SKELETON_KEYS = [1, 2, 3] as const;

type NotificationPreviewBodyProps = {
  onSelect: (item: NotificationItem) => void;
};

export function NotificationPreviewBody({ onSelect }: NotificationPreviewBodyProps): ReactNode {
  const previewItems = useNotificationStore((state) => state.previewItems);
  const previewStatus = useNotificationStore((state) => state.previewStatus);
  const previewError = useNotificationStore((state) => state.previewErrorMessage);
  const actionError = useNotificationStore((state) => state.actionErrorMessage);
  const pendingReadIds = useNotificationStore((state) => state.pendingReadIds);

  if (previewStatus === NOTIFICATION_LOAD_STATUS.LOADING && previewItems.length === 0) {
    return (
      <div className="flex flex-col gap-3 p-4" aria-label={UI_TEXTS.LOADING}>
        {SKELETON_KEYS.map((key) => (
          <div key={key} className="flex items-start gap-3">
            <Skeleton className="size-9 shrink-0 rounded-full" />
            <div className="flex flex-1 flex-col gap-1.5">
              <Skeleton className="h-4 w-3/4 rounded-sm" />
              <Skeleton className="h-3 w-full rounded-sm" />
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (previewStatus === NOTIFICATION_LOAD_STATUS.ERROR && previewItems.length === 0) {
    return (
      <div className="flex flex-col gap-3 p-4">
        <InlineAlert variant="error" title={NOTIFICATION_TEXTS.LOAD_ERROR}>
          {previewError ?? undefined}
        </InlineAlert>
        <Button
          variant="secondary"
          onClick={() => void useNotificationStore.getState().loadPreview()}
        >
          {UI_TEXTS.RETRY}
        </Button>
      </div>
    );
  }
  if (previewItems.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 px-6 py-8 text-center">
        <BellIcon
          size={ICON_SIZE.LARGE}
          weight={ICON_WEIGHT}
          aria-hidden="true"
          className="text-fg-secondary"
        />
        <p className="text-body font-semibold text-fg">{NOTIFICATION_TEXTS.EMPTY_TITLE}</p>
        <p className="text-small text-fg-secondary">
          {NOTIFICATION_TEXTS.PREVIEW_EMPTY_DESCRIPTION}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      {actionError === null ? null : (
        <div className="border-b border-border p-3">
          <InlineAlert variant="error" title={actionError} />
        </div>
      )}
      <div className="max-h-96 overflow-y-auto">
        {previewItems.map((item) => (
          <NotificationListItem
            key={item.notificationId}
            notification={item}
            isPending={pendingReadIds[item.notificationId] === true}
            onSelect={onSelect}
          />
        ))}
      </div>
    </div>
  );
}
