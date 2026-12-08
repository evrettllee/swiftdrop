import { create } from 'zustand';
import { setSoundEnabled } from '@/shared/lib/sound';
import { useAuthStore } from '@/shared/session';
import { getUserSettings, updateUserSettings } from '../api/user-settings-api';
import type { UpdateUserSettingsInput } from '../api/user-settings-schemas';
import {
  type ConfigurableNotificationCategory,
  isCategoryAllowedForRole,
  SETTINGS_LOAD_STATUS,
  SOUND_PREFERENCE_KEY,
  USER_SETTINGS_DEFAULTS,
} from '../config/settings-config';
import {
  abortActiveSettingsLoad,
  runSettingsLoad,
  type UserSettingsFetcher,
  type UserSettingsSnapshot,
  type UserSettingsUpdateResult,
  type UserSettingsUpdater,
} from './user-settings-loader';
import { runSettingsUpdate } from './user-settings-updater';

type UserSettingsState = UserSettingsSnapshot & {
  ensureLoaded: () => Promise<void>;
  reload: () => Promise<void>;
  preloadSilently: () => Promise<void>;
  loadWith: (fetcher: UserSettingsFetcher) => Promise<void>;
  toggleCategory: (
    category: ConfigurableNotificationCategory,
    nextValue: boolean,
    updater?: UserSettingsUpdater,
  ) => Promise<UserSettingsUpdateResult>;
  toggleSound: (
    nextValue: boolean,
    updater?: UserSettingsUpdater,
  ) => Promise<UserSettingsUpdateResult>;
  clearSaveError: () => void;
  reset: () => void;
};

type Setter = (updater: (state: UserSettingsSnapshot) => Partial<UserSettingsSnapshot>) => void;
type Getter = () => UserSettingsSnapshot;

const INITIAL_SNAPSHOT: Omit<UserSettingsSnapshot, 'loadToken'> = {
  ownerUserId: null,
  settings: null,
  status: SETTINGS_LOAD_STATUS.IDLE,
  errorMessage: null,
  saveErrorMessage: null,
  pendingKeys: {},
};

let mutationChain: Promise<unknown> = Promise.resolve();

function enqueueMutation<T>(task: () => Promise<T>): Promise<T> {
  const next = mutationChain.then(task, task);
  mutationChain = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

function enqueueUpdate(
  key: string,
  input: UpdateUserSettingsInput,
  updater: UserSettingsUpdater,
  get: Getter,
  set: Setter,
): Promise<UserSettingsUpdateResult> {
  if (get().pendingKeys[key] === true || get().settings === null) {
    return Promise.resolve({ ok: false, errorMessage: null });
  }
  set((prev) => ({ saveErrorMessage: null, pendingKeys: { ...prev.pendingKeys, [key]: true } }));
  return enqueueMutation(() => runSettingsUpdate(key, input, updater, get, set));
}

export const useUserSettingsStore = create<UserSettingsState>()((set, get) => ({
  ...INITIAL_SNAPSHOT,
  loadToken: 0,

  ensureLoaded: async () => {
    const user = useAuthStore.getState().user;
    const state = get();
    if (
      user !== null &&
      !(state.ownerUserId === user.userId && state.status === SETTINGS_LOAD_STATUS.READY)
    ) {
      await runSettingsLoad(getUserSettings, { silent: false }, get, set);
    }
  },

  reload: () => runSettingsLoad(getUserSettings, { silent: false }, get, set),

  preloadSilently: async () => {
    const user = useAuthStore.getState().user;
    const state = get();
    if (user !== null && !(state.ownerUserId === user.userId && state.settings !== null)) {
      await runSettingsLoad(getUserSettings, { silent: true }, get, set);
    }
  },

  loadWith: (fetcher) => runSettingsLoad(fetcher, { silent: false }, get, set),

  toggleCategory: (category, nextValue, updater = updateUserSettings) => {
    const user = useAuthStore.getState().user;
    if (user === null || !isCategoryAllowedForRole(user.role, category)) {
      return Promise.resolve({ ok: false, errorMessage: null });
    }
    return enqueueUpdate(category, { notifications: { [category]: nextValue } }, updater, get, set);
  },

  toggleSound: (nextValue, updater = updateUserSettings) =>
    enqueueUpdate(SOUND_PREFERENCE_KEY, { soundEnabled: nextValue }, updater, get, set),

  clearSaveError: () => set(() => ({ saveErrorMessage: null })),

  reset: () => {
    abortActiveSettingsLoad();
    setSoundEnabled(USER_SETTINGS_DEFAULTS.SOUND_ENABLED);
    set((state) => ({ ...INITIAL_SNAPSHOT, loadToken: state.loadToken + 1 }));
  },
}));

export function resetUserSettingsStore(): void {
  useUserSettingsStore.getState().reset();
}
