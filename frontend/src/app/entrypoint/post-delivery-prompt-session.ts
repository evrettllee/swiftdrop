import { resetPostDeliveryPromptState } from '@/features/order-review';
import { useAuthStore } from '@/shared/session';
import { isSessionOwnerChanged } from './session-owner';

export function bindPostDeliveryPromptToSession(): () => void {
  return useAuthStore.subscribe((state, previous) => {
    if (isSessionOwnerChanged(previous, state)) {
      resetPostDeliveryPromptState();
    }
  });
}
