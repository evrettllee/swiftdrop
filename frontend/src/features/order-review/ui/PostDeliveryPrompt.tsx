import { StarIcon, XIcon } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { formatOrderNumber } from '@/entities/order';
import { ICON_SIZE, ICON_WEIGHT, NOTIFICATION_EVENT_TYPE } from '@/shared/config';
import { onTypedSocketEvent, SOCKET_EVENTS } from '@/shared/realtime';
import { useAuthStore } from '@/shared/session';
import { Button } from '@/shared/ui/button';
import { IconButton } from '@/shared/ui/icon-button';
import { ORDER_REVIEW_TEXTS } from '../config/texts';
import {
  dismissPostDeliveryPrompt,
  enqueuePostDeliveryPrompt,
  probeLatestUnratedOrder,
  usePostDeliveryPromptStore,
} from '../model/post-delivery-prompt';
import { canShowPostDeliveryPrompt } from '../model/prompt-visibility';
import { OrderReviewDialog } from './OrderReviewDialog';

function PostDeliveryPromptCard({
  orderId,
  onDismiss,
  onRate,
}: {
  orderId: number;
  onDismiss: () => void;
  onRate: () => void;
}) {
  return (
    <aside
      data-floating-prompt="true"
      aria-label={ORDER_REVIEW_TEXTS.promptTitle(formatOrderNumber(orderId))}
      className="fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 rounded-xl border border-border bg-surface p-3 shadow-lg lg:inset-x-auto lg:end-6 lg:bottom-6 lg:w-[27.5rem] lg:max-w-[calc(100%-3rem)] lg:p-4"
    >
      <div className="flex items-start gap-3">
        <StarIcon
          size={ICON_SIZE.LARGE}
          weight={ICON_WEIGHT}
          aria-hidden="true"
          className="mt-0.5 shrink-0 text-star"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="font-semibold">
              {ORDER_REVIEW_TEXTS.promptTitle(formatOrderNumber(orderId))}
            </p>
            <IconButton
              aria-label={ORDER_REVIEW_TEXTS.PROMPT_CLOSE}
              onClick={onDismiss}
              className="-me-2 -mt-2 shrink-0"
            >
              <XIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />
            </IconButton>
          </div>
          <p className="mt-1 text-small text-pretty text-fg-secondary">
            {ORDER_REVIEW_TEXTS.PROMPT_TEXT}
          </p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        <Button variant="text" onClick={onDismiss} className="shrink-0">
          {ORDER_REVIEW_TEXTS.PROMPT_DISMISS}
        </Button>
        <Button onClick={onRate} className="min-w-0 flex-1 lg:flex-initial">
          {ORDER_REVIEW_TEXTS.RATE_ACTION}
        </Button>
      </div>
    </aside>
  );
}

export function PostDeliveryPrompt() {
  const { pathname } = useLocation();
  const userId = useAuthStore((state) => state.user?.userId ?? null);
  const sessionEpoch = useAuthStore((state) => state.sessionEpoch);
  const promptUserId = usePostDeliveryPromptStore((state) => state.userId);
  const promptOrderId = usePostDeliveryPromptStore((state) => state.orderId);
  const visibleReviewSurfaceCount = usePostDeliveryPromptStore(
    (state) => state.visibleReviewSurfaceCount,
  );
  const orderPageContext = usePostDeliveryPromptStore((state) => state.orderPageContext);
  const [dialogOrderId, setDialogOrderId] = useState<number | null>(null);

  useEffect(() => {
    if (userId === null) {
      return undefined;
    }
    void probeLatestUnratedOrder(userId, sessionEpoch);

    return onTypedSocketEvent(SOCKET_EVENTS.NOTIFICATION_NEW, ({ notification }) => {
      const orderId = notification.payload.orderId;
      if (
        notification.eventType === NOTIFICATION_EVENT_TYPE.ORDER_DELIVERED &&
        typeof orderId === 'number'
      ) {
        enqueuePostDeliveryPrompt(userId, orderId);
      }
    });
  }, [userId, sessionEpoch]);

  const isVisible = canShowPostDeliveryPrompt({
    pathname,
    userId,
    promptUserId,
    promptOrderId,
    visibleReviewSurfaceCount,
    orderPageContext,
  });
  const activeOrderId = isVisible ? promptOrderId : null;

  return (
    <>
      {activeOrderId === null || userId === null ? null : (
        <PostDeliveryPromptCard
          orderId={activeOrderId}
          onDismiss={() => dismissPostDeliveryPrompt(userId, activeOrderId)}
          onRate={() => setDialogOrderId(activeOrderId)}
        />
      )}
      <OrderReviewDialog orderId={dialogOrderId} onClose={() => setDialogOrderId(null)} />
    </>
  );
}
