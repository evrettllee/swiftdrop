import { useCallback } from 'react';
import { useNavigate } from 'react-router';
import {
  NOTIFICATION_TEXTS,
  resolveNotificationDestination,
  useNotificationStore,
} from '@/entities/notification';
import type { NotificationItem } from '@/shared/api';
import { useAuthStore } from '@/shared/session';
import { showToast } from '@/shared/ui/toast';

const MARK_READ_ERROR_TOAST_KEY = 'notification-mark-read-error';

export function useNotificationNavigation(): (
  notification: NotificationItem,
  afterSelect?: () => void,
) => Promise<void> {
  const navigate = useNavigate();
  const role = useAuthStore((state) => state.user?.role ?? null);

  return useCallback(
    async (notification, afterSelect) => {
      if (role === null) {
        return;
      }
      if (!notification.isRead) {
        const result = await useNotificationStore.getState().markRead(notification.notificationId);
        if (!result.ok) {
          showToast({
            key: MARK_READ_ERROR_TOAST_KEY,
            variant: 'error',
            title: NOTIFICATION_TEXTS.MARK_READ_ERROR,
            text: result.errorMessage ?? NOTIFICATION_TEXTS.MARK_READ_ERROR,
          });
          return;
        }
      }
      afterSelect?.();
      const destination = resolveNotificationDestination(notification, role);
      if (destination !== null) {
        void navigate(destination);
      }
    },
    [navigate, role],
  );
}
