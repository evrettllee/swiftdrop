import { invalidateSessionRotation } from '@/shared/realtime';
import { useAuthStore } from '@/shared/session';
import { isSessionOwnerChanged } from './session-owner';

export function bindSessionRotationCleanup(): () => void {
  return useAuthStore.subscribe((state, previous) => {
    if (isSessionOwnerChanged(previous, state)) {
      invalidateSessionRotation();
    }
  });
}
