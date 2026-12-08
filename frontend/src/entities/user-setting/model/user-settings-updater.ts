import { API_ERROR_MESSAGES, getApiErrorMessage } from '@/shared/api';
import { setSoundEnabled } from '@/shared/lib/sound';
import { useAuthStore } from '@/shared/session';
import { updateUserSettings } from '../api/user-settings-api';
import type { UpdateUserSettingsInput } from '../api/user-settings-schemas';
import { SETTINGS_LOAD_STATUS } from '../config/settings-config';
import type {
  UserSettingsSnapshot,
  UserSettingsUpdateResult,
  UserSettingsUpdater,
} from './user-settings-loader';

type Setter = (updater: (state: UserSettingsSnapshot) => Partial<UserSettingsSnapshot>) => void;
type Getter = () => UserSettingsSnapshot;

function clearPendingKey(
  pendingKeys: Readonly<Record<string, boolean>>,
  key: string,
): Record<string, boolean> {
  return Object.fromEntries(Object.entries(pendingKeys).filter(([entry]) => entry !== key));
}

export async function runSettingsUpdate(
  key: string,
  input: UpdateUserSettingsInput,
  updater: UserSettingsUpdater = updateUserSettings,
  get: Getter,
  set: Setter,
): Promise<UserSettingsUpdateResult> {
  const user = useAuthStore.getState().user;
  const current = get();
  if (user === null || current.settings === null) {
    set((state) => ({ pendingKeys: clearPendingKey(state.pendingKeys, key) }));
    return { ok: false, errorMessage: null };
  }

  const requestEpoch = useAuthStore.getState().sessionEpoch;
  const expectedToken = current.loadToken;

  try {
    const saved = await updater(user.role, input);
    const auth = useAuthStore.getState();
    if (
      auth.sessionEpoch !== requestEpoch ||
      auth.user?.userId !== user.userId ||
      get().loadToken !== expectedToken
    ) {
      return { ok: false, errorMessage: null };
    }
    setSoundEnabled(saved.soundEnabled);
    set((state) => ({
      settings: saved,
      status: SETTINGS_LOAD_STATUS.READY,
      saveErrorMessage: null,
      pendingKeys: clearPendingKey(state.pendingKeys, key),
    }));
    return { ok: true, errorMessage: null };
  } catch (error) {
    const errorMessage = getApiErrorMessage(error, API_ERROR_MESSAGES.GENERIC);
    const auth = useAuthStore.getState();
    if (
      auth.sessionEpoch !== requestEpoch ||
      auth.user?.userId !== user.userId ||
      get().loadToken !== expectedToken
    ) {
      return { ok: false, errorMessage: null };
    }
    set((state) => ({
      saveErrorMessage: errorMessage,
      pendingKeys: clearPendingKey(state.pendingKeys, key),
    }));
    return { ok: false, errorMessage };
  }
}
