import { useEffect, useRef } from 'react';
import {
  didLastUnreadSyncSucceed,
  NOTIFICATION_LOAD_STATUS,
  useNotificationStore,
} from '@/entities/notification';
import { useTabResume } from '@/shared/lib/dom';
import { playBeep } from '@/shared/lib/sound';
import { onTypedSocketEvent, SOCKET_EVENTS, useSocketReconnect } from '@/shared/realtime';
import { useAuthStore } from '@/shared/session';

const RECONCILE_COOLDOWN_MS = 1000;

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
  const lastSuccessAtRef = useRef(0);

  const reconcile = (force = false) => {
    const now = Date.now();
    if (userId === null || (!force && now - lastSuccessAtRef.current < RECONCILE_COOLDOWN_MS)) {
      return;
    }
    const store = useNotificationStore.getState();
    const requestTasks: Promise<void>[] = [store.syncUnreadCount({ silent: true })];
    if (store.listStatus !== NOTIFICATION_LOAD_STATUS.IDLE) {
      requestTasks.push(store.loadInitialPage());
    }
    if (store.previewStatus !== NOTIFICATION_LOAD_STATUS.IDLE) {
      requestTasks.push(store.loadPreview());
    }
    void Promise.all(requestTasks).then(() => {
      if (useAuthStore.getState().user?.userId !== userId) {
        return;
      }
      const latest = useNotificationStore.getState();
      const allOk =
        didLastUnreadSyncSucceed() &&
        latest.listStatus !== NOTIFICATION_LOAD_STATUS.ERROR &&
        latest.previewStatus !== NOTIFICATION_LOAD_STATUS.ERROR;
      lastSuccessAtRef.current = allOk ? Date.now() : 0;
    });
  };

  useEffect(() => {
    lastSuccessAtRef.current = 0;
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

  useSocketReconnect(() => reconcile(true));
  useTabResume(() => reconcile(false), userId !== null);
}
