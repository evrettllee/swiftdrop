import { API_ERROR_MESSAGES, getApiErrorMessage, type HttpOptions } from '@/shared/api';
import { setSoundEnabled } from '@/shared/lib/sound';
import { type Role, useAuthStore } from '@/shared/session';
import type { UpdateUserSettingsInput, UserSettings } from '../api/user-settings-schemas';
import { SETTINGS_LOAD_STATUS, type SettingsLoadStatus } from '../config/settings-config';

export type UserSettingsFetcher = (role: Role, options?: HttpOptions) => Promise<UserSettings>;

export type UserSettingsUpdater = (
  role: Role,
  input: UpdateUserSettingsInput,
) => Promise<UserSettings>;

export type UserSettingsSnapshot = {
  ownerUserId: number | null;
  settings: UserSettings | null;
  status: SettingsLoadStatus;
  errorMessage: string | null;
  saveErrorMessage: string | null;
  pendingKeys: Readonly<Record<string, boolean>>;
  loadToken: number;
};

export type UserSettingsUpdateResult = {
  ok: boolean;
  errorMessage: string | null;
};

type Setter = (updater: (state: UserSettingsSnapshot) => Partial<UserSettingsSnapshot>) => void;
type Getter = () => UserSettingsSnapshot;

let activeLoadPromise: Promise<void> | null = null;
let activeLoadController: AbortController | null = null;
let activeLoadSurfaceError = false;

function isSessionValidFor(userId: number, requestEpoch: number): boolean {
  const auth = useAuthStore.getState();

  return auth.sessionEpoch === requestEpoch && auth.user?.userId === userId;
}

export function abortActiveSettingsLoad(): void {
  activeLoadController?.abort();
  activeLoadController = null;
  activeLoadPromise = null;
  activeLoadSurfaceError = false;
}

async function performLoadAttempt(
  fetcher: UserSettingsFetcher,
  context: {
    userId: number;
    role: Role;
    requestEpoch: number;
    nextToken: number;
    silent: boolean;
    controller: AbortController;
  },
  get: Getter,
  set: Setter,
): Promise<void> {
  try {
    const loaded = await fetcher(context.role, {
      signal: context.controller.signal,
      skipAuthRetry: context.silent,
    });
    if (
      !isSessionValidFor(context.userId, context.requestEpoch) ||
      get().loadToken !== context.nextToken
    ) {
      return;
    }
    setSoundEnabled(loaded.soundEnabled);
    set(() => ({ settings: loaded, status: SETTINGS_LOAD_STATUS.READY, errorMessage: null }));
  } catch (error) {
    if (
      context.controller.signal.aborted ||
      !isSessionValidFor(context.userId, context.requestEpoch) ||
      get().loadToken !== context.nextToken
    ) {
      return;
    }
    if (activeLoadSurfaceError) {
      set(() => ({
        status: SETTINGS_LOAD_STATUS.ERROR,
        errorMessage: getApiErrorMessage(error, API_ERROR_MESSAGES.GENERIC),
      }));
    }
  } finally {
    if (activeLoadController === context.controller) {
      activeLoadController = null;
      activeLoadPromise = null;
      activeLoadSurfaceError = false;
    }
  }
}

export async function runSettingsLoad(
  fetcher: UserSettingsFetcher,
  options: { silent: boolean },
  get: Getter,
  set: Setter,
): Promise<void> {
  const user = useAuthStore.getState().user;
  if (user === null) {
    return;
  }
  const state = get();
  if (
    activeLoadPromise !== null &&
    state.ownerUserId === user.userId &&
    state.status === SETTINGS_LOAD_STATUS.LOADING
  ) {
    if (!options.silent) {
      activeLoadSurfaceError = true;
    }
    return activeLoadPromise;
  }

  abortActiveSettingsLoad();
  const controller = new AbortController();
  activeLoadController = controller;
  activeLoadSurfaceError = !options.silent;
  const nextToken = state.loadToken + 1;
  set(() => ({
    ownerUserId: user.userId,
    loadToken: nextToken,
    errorMessage: options.silent ? state.errorMessage : null,
    status: options.silent && state.settings !== null ? state.status : SETTINGS_LOAD_STATUS.LOADING,
  }));

  const promise = performLoadAttempt(
    fetcher,
    {
      userId: user.userId,
      role: user.role,
      requestEpoch: useAuthStore.getState().sessionEpoch,
      nextToken,
      silent: options.silent,
      controller,
    },
    get,
    set,
  );
  activeLoadPromise = promise;
  return promise;
}
