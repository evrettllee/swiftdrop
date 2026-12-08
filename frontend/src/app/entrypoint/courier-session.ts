import { resetCourierSessionState } from '@/entities/courier';
import { useAuthStore } from '@/shared/session';
import { isSessionOwnerChanged } from './session-owner';

export function bindCourierSessionCleanup(): () => void {
  return useAuthStore.subscribe((state, previous) => {
    if (isSessionOwnerChanged(previous, state)) {
      resetCourierSessionState();
    }
  });
}
