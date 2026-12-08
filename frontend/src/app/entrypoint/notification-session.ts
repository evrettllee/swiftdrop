import { resetNotificationStore } from '@/entities/notification';
import { useAuthStore } from '@/shared/session';
import { isSessionOwnerChanged } from './session-owner';

export function bindNotificationsToSession(): () => void {
  return useAuthStore.subscribe((state, previous) => {
    if (isSessionOwnerChanged(previous, state)) {
      resetNotificationStore();
    }
  });
}
