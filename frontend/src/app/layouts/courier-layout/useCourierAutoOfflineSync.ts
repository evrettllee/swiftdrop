import { useEffect } from 'react';
import {
  getUnshownAutoOfflineAt,
  markAutoOfflineNoticeShown,
  refreshCourierProfile,
  setCourierAutoOffline,
  useCourierProfile,
} from '@/entities/courier';
import { MS_PER_SECOND } from '@/shared/config';
import { onTypedSocketEvent, SOCKET_EVENTS, useSocketReconnect } from '@/shared/realtime';
import { useAuthStore } from '@/shared/session';
import { hideToast, showToast } from '@/shared/ui/toast';

export const COURIER_AUTO_OFFLINE_TOAST_KEY = 'courier-auto-offline';
const COURIER_AUTO_OFFLINE_TOAST_DURATION_MS = 12 * MS_PER_SECOND;

export const COURIER_AUTO_OFFLINE_TEXTS = {
  TITLE: 'Вы сняты с линии',
  DESCRIPTION:
    'Мы долго не получали вашу геопозицию. Чтобы снова получать заказы, выйдите на линию.',
} as const;

export function useCourierAutoOfflineSync(): void {
  const userId = useAuthStore((state) => state.user?.userId ?? null);
  const profile = useCourierProfile();

  useEffect(
    () =>
      onTypedSocketEvent(SOCKET_EVENTS.COURIER_AUTO_OFFLINE, ({ autoOfflineAt }) => {
        setCourierAutoOffline(autoOfflineAt);
        void refreshCourierProfile();
      }),
    [],
  );

  useSocketReconnect(() => {
    void refreshCourierProfile();
  });

  useEffect(() => {
    if (profile?.isAvailable) {
      hideToast(COURIER_AUTO_OFFLINE_TOAST_KEY);

      return;
    }

    const unshownAt = getUnshownAutoOfflineAt(userId, profile);

    if (userId === null || unshownAt === null) {
      return;
    }

    markAutoOfflineNoticeShown(userId, unshownAt);
    showToast({
      key: COURIER_AUTO_OFFLINE_TOAST_KEY,
      variant: 'warning',
      title: COURIER_AUTO_OFFLINE_TEXTS.TITLE,
      text: COURIER_AUTO_OFFLINE_TEXTS.DESCRIPTION,
      durationMs: COURIER_AUTO_OFFLINE_TOAST_DURATION_MS,
    });
  }, [userId, profile]);

  useEffect(
    () => () => {
      hideToast(COURIER_AUTO_OFFLINE_TOAST_KEY);
    },
    [userId],
  );
}
