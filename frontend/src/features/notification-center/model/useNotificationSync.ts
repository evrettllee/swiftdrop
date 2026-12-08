import { useEffect } from 'react';
import { NOTIFICATION_LOAD_STATUS, useNotificationStore } from '@/entities/notification';
import { playBeep } from '@/shared/lib/sound';
import { onTypedSocketEvent, SOCKET_EVENTS, useSocketReconnect } from '@/shared/realtime';
import { useAuthStore } from '@/shared/session';

function subscribeNotificationEvents(): () => void {
  const offNew = onTypedSocketEvent(SOCKET_EVENTS.NOTIFICATION_NEW, ({ notification }) => {
    const isNewUnread = useNotificationStore.getState().handleRealtimeNew(notification);
    if (isNewUnread) {
      void playBeep();
    }
  });
  const offRead = onTypedSocketEvent(
    SOCKET_EVENTS.NOTIFICATION_READ,
    ({ notificationId, readAt }) =>
      useNotificationStore.getState().handleRealtimeRead(notificationId, readAt),
  );
  const offReadBatch = onTypedSocketEvent(
    SOCKET_EVENTS.NOTIFICATION_READ_BATCH,
    ({ notificationIds, readAt }) =>
      useNotificationStore.getState().handleRealtimeReadBatch(notificationIds, readAt),
  );
  const offReadAll = onTypedSocketEvent(SOCKET_EVENTS.NOTIFICATION_READ_ALL, ({ readAt }) =>
    useNotificationStore.getState().handleRealtimeReadAll(readAt),
  );

  return () => {
    offNew();
    offRead();
    offReadBatch();
    offReadAll();
  };
}

export function useNotificationSync(): void {
  const userId = useAuthStore((state) => state.user?.userId ?? null);

  useEffect(() => {
    if (userId !== null) {
      void useNotificationStore.getState().syncUnreadCount({ silent: true });
    }
  }, [userId]);

  useEffect(() => {
    if (userId === null) {
      return;
    }
    return subscribeNotificationEvents();
  }, [userId]);

  useSocketReconnect(() => {
    if (userId === null) {
      return;
    }
    const store = useNotificationStore.getState();
    void store.syncUnreadCount({ silent: true });
    if (store.listStatus !== NOTIFICATION_LOAD_STATUS.IDLE) {
      void store.loadInitialPage();
    }
    if (store.previewStatus !== NOTIFICATION_LOAD_STATUS.IDLE) {
      void store.loadPreview();
    }
  });
}
