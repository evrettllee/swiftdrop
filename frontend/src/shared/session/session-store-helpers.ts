import {
  ApiError,
  HTTP_STATUS,
  NETWORK_ERROR_STATUS,
  SERVER_ERROR_STATUS_MIN,
  setHttpSessionGuard,
  setSessionExpiredHandler,
} from '@/shared/api';
import { AUTH_STATUS, type AuthStatus } from './auth-status';
import {
  AUTH_SYNC_EVENT,
  getCurrentAuthSyncSeq,
  isAuthSyncGuestState,
  markSyncStateAuthenticated,
  publishAuthSyncEvent,
} from './auth-sync';
import type { AuthUser } from './auth-user';
import { fetchCurrentUser } from './session-api';

export type AuthStateSnapshot = {
  user: AuthUser | null;
  status: AuthStatus;
  sessionEpoch: number;
  verificationCooldownUntilMs: number | null;
};

export type AuthStateUpdater = (
  updater: (state: AuthStateSnapshot) => Partial<AuthStateSnapshot>,
) => void;

export const GUEST_STATE = {
  user: null,
  status: AUTH_STATUS.GUEST,
  verificationCooldownUntilMs: null,
} as const;

export function toAuthenticatedState(
  state: AuthStateSnapshot,
  user: AuthUser,
  cooldownMs: number | null,
): Partial<AuthStateSnapshot> {
  return {
    user,
    status: AUTH_STATUS.AUTHENTICATED,
    verificationCooldownUntilMs: cooldownMs,
    sessionEpoch: state.sessionEpoch + 1,
  };
}

export function toGuestState(state: AuthStateSnapshot): Partial<AuthStateSnapshot> {
  return { ...GUEST_STATE, sessionEpoch: state.sessionEpoch + 1 };
}

export function applySyncedUser(
  state: AuthStateSnapshot,
  nextUser: AuthUser,
  expectedEpoch?: number,
): Partial<AuthStateSnapshot> {
  if (
    (expectedEpoch !== undefined && state.sessionEpoch !== expectedEpoch) ||
    state.user === null ||
    state.user.userId !== nextUser.userId
  ) {
    return state;
  }
  return {
    user: nextUser,
    verificationCooldownUntilMs: nextUser.emailVerified ? null : state.verificationCooldownUntilMs,
  };
}

export function publishAuthTransition(previousUserId: number | null, nextUserId: number): void {
  publishAuthSyncEvent(
    previousUserId !== null && previousUserId !== nextUserId
      ? AUTH_SYNC_EVENT.ACCOUNT_CHANGED
      : AUTH_SYNC_EVENT.LOGIN,
  );
}

function isTransientAuthError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.status === NETWORK_ERROR_STATUS || error.status >= SERVER_ERROR_STATUS_MIN)
  );
}

function applyRevalidatedUser(
  state: AuthStateSnapshot,
  user: AuthUser,
): Partial<AuthStateSnapshot> {
  const isSameIdentity =
    state.status === AUTH_STATUS.AUTHENTICATED &&
    state.user !== null &&
    state.user.userId === user.userId &&
    state.user.role === user.role;

  return isSameIdentity
    ? applySyncedUser(state, user)
    : toAuthenticatedState(state, user, state.verificationCooldownUntilMs);
}

export async function runSingleRevalidation(
  get: () => AuthStateSnapshot,
  set: AuthStateUpdater,
): Promise<void> {
  const requestEpoch = get().sessionEpoch;
  try {
    const user = await fetchCurrentUser();
    if (get().sessionEpoch !== requestEpoch) return;
    if (isAuthSyncGuestState()) markSyncStateAuthenticated();
    set((state) => applyRevalidatedUser(state, user));
  } catch (error) {
    if (get().sessionEpoch !== requestEpoch || isTransientAuthError(error)) return;
    if (
      error instanceof ApiError &&
      (error.status === HTTP_STATUS.UNAUTHORIZED || error.status === HTTP_STATUS.FORBIDDEN) &&
      get().status !== AUTH_STATUS.GUEST
    ) {
      set(toGuestState);
    }
  }
}

export function registerSessionHttpHooks(
  getState: () => AuthStateSnapshot,
  expireSession: () => void,
): void {
  setHttpSessionGuard({
    getEpoch: () => getState().sessionEpoch,
    getSyncSeq: () => getCurrentAuthSyncSeq(),
    isRefreshBlocked: () => isAuthSyncGuestState(),
  });

  setSessionExpiredHandler((expectedEpoch) => {
    const state = getState();
    if (
      (expectedEpoch === undefined || state.sessionEpoch === expectedEpoch) &&
      state.status !== AUTH_STATUS.GUEST
    ) {
      expireSession();
      publishAuthSyncEvent(AUTH_SYNC_EVENT.SESSION_EXPIRED);
    }
  });
}
