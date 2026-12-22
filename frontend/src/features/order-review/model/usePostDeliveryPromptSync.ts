import { useEffect } from 'react';
import { NOTIFICATION_EVENT_TYPE } from '@/shared/config';
import { onTypedSocketEvent, SOCKET_EVENTS } from '@/shared/realtime';
import { useAuthStore } from '@/shared/session';
import { enqueuePostDeliveryPrompt, probeLatestUnratedOrder } from './post-delivery-prompt';

export function usePostDeliveryPromptSync(): void {
  const userId = useAuthStore((state) => state.user?.userId ?? null);
  const sessionEpoch = useAuthStore((state) => state.sessionEpoch);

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
}
