import type { ReactNode } from 'react';
import { NOTIFICATION_TEXTS } from '@/entities/notification';
import { UI_TEXTS } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { Skeleton } from '@/shared/ui/skeleton';

const SKELETON_ROWS = [1, 2, 3, 4] as const;

export function NotificationsListSkeleton(): ReactNode {
  return (
    <div
      aria-label={UI_TEXTS.LOADING}
      className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm"
    >
      {SKELETON_ROWS.map((row) => (
        <div
          key={row}
          className="flex items-start gap-3 border-b border-border px-4 py-3.5 last:border-b-0"
        >
          <Skeleton className="size-9 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-2/3 rounded-sm" />
            <Skeleton className="h-3.5 w-full rounded-sm" />
            <Skeleton className="h-3 w-24 rounded-sm" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function NotificationsErrorBanner({
  message,
  onRetry,
}: {
  message: string | null;
  onRetry: () => void;
}): ReactNode {
  return (
    <div className="flex flex-col items-start gap-3">
      <InlineAlert variant="error" title={NOTIFICATION_TEXTS.LOAD_ERROR}>
        {message ?? undefined}
      </InlineAlert>
      <Button variant="secondary" onClick={onRetry}>
        {UI_TEXTS.RETRY}
      </Button>
    </div>
  );
}
