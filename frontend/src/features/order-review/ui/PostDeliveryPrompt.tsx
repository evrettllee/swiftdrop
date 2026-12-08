import { StarIcon, XIcon } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { matchPath, useLocation } from 'react-router';
import { formatOrderNumber } from '@/entities/order';
import { ICON_SIZE, ICON_WEIGHT, NOTIFICATION_EVENT_TYPE } from '@/shared/config';
import { onTypedSocketEvent, SOCKET_EVENTS } from '@/shared/realtime';
import { APP_ROUTES, ORDER_DETAILS_PATTERN } from '@/shared/routes';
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
import { OrderReviewDialog } from './OrderReviewDialog';

function shouldSuppressPrompt(pathname: string): boolean {
  return (
    matchPath({ path: APP_ROUTES.ORDERS, end: true }, pathname) !== null ||
    matchPath({ path: ORDER_DETAILS_PATTERN, end: true }, pathname) !== null ||
    matchPath({ path: APP_ROUTES.ORDER_NEW, end: true }, pathname) !== null
  );
}

export function PostDeliveryPrompt() {
  const { pathname } = useLocation();
  const userId = useAuthStore((state) => state.user?.userId ?? null);
  const sessionEpoch = useAuthStore((state) => state.sessionEpoch);
  const promptUserId = usePostDeliveryPromptStore((state) => state.userId);
  const promptOrderId = usePostDeliveryPromptStore((state) => state.orderId);
  const [dialogOrderId, setDialogOrderId] = useState<number | null>(null);

  useEffect(() => {
    if (userId === null) {
      return;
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

  const activeOrderId =
    userId !== null && promptUserId === userId && !shouldSuppressPrompt(pathname)
      ? promptOrderId
      : null;

  return (
    <>
      {activeOrderId === null || userId === null ? null : (
        <aside
          aria-label={ORDER_REVIEW_TEXTS.promptTitle(formatOrderNumber(activeOrderId))}
          className="mb-4 w-full rounded-xl border border-border bg-surface p-4 shadow-sm lg:fixed lg:end-6 lg:bottom-6 lg:z-30 lg:mb-0 lg:w-[calc(100%-2rem)] lg:max-w-sm lg:shadow-lg"
        >
          <div className="flex items-start gap-3">
            <StarIcon
              size={ICON_SIZE.LARGE}
              weight={ICON_WEIGHT}
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-star"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="font-semibold">
                {ORDER_REVIEW_TEXTS.promptTitle(formatOrderNumber(activeOrderId))}
              </p>
              <p className="text-small text-pretty text-fg-secondary">
                {ORDER_REVIEW_TEXTS.PROMPT_TEXT}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Button onClick={() => setDialogOrderId(activeOrderId)}>
                  {ORDER_REVIEW_TEXTS.RATE_ACTION}
                </Button>
                <Button
                  variant="text"
                  onClick={() => dismissPostDeliveryPrompt(userId, activeOrderId)}
                >
                  {ORDER_REVIEW_TEXTS.PROMPT_DISMISS}
                </Button>
              </div>
            </div>
            <IconButton
              aria-label={ORDER_REVIEW_TEXTS.PROMPT_CLOSE}
              onClick={() => dismissPostDeliveryPrompt(userId, activeOrderId)}
              className="-me-2 -mt-2 shrink-0"
            >
              <XIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />
            </IconButton>
          </div>
        </aside>
      )}
      <OrderReviewDialog orderId={dialogOrderId} onClose={() => setDialogOrderId(null)} />
    </>
  );
}
