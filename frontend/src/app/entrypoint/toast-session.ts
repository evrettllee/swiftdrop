import { useAuthStore } from '@/shared/session';
import { hideToast } from '@/shared/ui/toast';
import { isSessionOwnerChanged } from './session-owner';

export function bindToastToSession(clearToast: () => void = hideToast): () => void {
  return useAuthStore.subscribe((state, previous) => {
    if (isSessionOwnerChanged(previous, state)) {
      clearToast();
    }
  });
}
