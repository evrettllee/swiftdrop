import { resetUserSettingsStore } from '@/entities/user-setting';
import { useAuthStore } from '@/shared/session';
import { isSessionOwnerChanged } from './session-owner';

export function bindUserSettingsToSession(): () => void {
  return useAuthStore.subscribe((state, previous) => {
    if (isSessionOwnerChanged(previous, state)) {
      resetUserSettingsStore();
    }
  });
}
