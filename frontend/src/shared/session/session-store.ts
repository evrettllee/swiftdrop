import { create } from 'zustand';
import { withRefreshLock } from '@/shared/api';
import { MS_PER_SECOND } from '@/shared/config';
import { AUTH_STATUS } from './auth-status';
import {
  AUTH_SYNC_EVENT,
  consumeOAuthFlowPending,
  isAuthSyncGuestState,
  isLogoutEventObsolete,
  publishAuthSyncEvent,
} from './auth-sync';
import type { AuthUser, LoginInput, RegisterInput } from './auth-user';
import { fetchCurrentUser, login, logout, register, setPasswordByLink } from './session-api';
import {
  applySyncedUser,
  type AuthStateSnapshot,
  publishAuthTransition,
  registerSessionHttpHooks,
  runSingleRevalidation,
  toAuthenticatedState,
  toGuestState,
} from './session-store-helpers';

const RESEND_COOLDOWN_SECONDS = 60;
export const EMAIL_VERIFICATION_RESEND_COOLDOWN_MS = RESEND_COOLDOWN_SECONDS * MS_PER_SECOND;

type RevalidateOptions = { source?: 'sync' | 'resume' | 'manual' };

type AuthState = AuthStateSnapshot & {
  initialize: () => Promise<void>;
  revalidateSession: (options?: RevalidateOptions) => Promise<void>;
  applyRemoteLogout: (eventSeq?: number) => void;
  signIn: (input: LoginInput) => Promise<void>;
  signUp: (input: RegisterInput) => Promise<void>;
  signInByPasswordLink: (token: string, password: string) => Promise<AuthUser>;
  adoptAuthenticatedUser: (user: AuthUser) => void;
  notifySessionReplaced: () => void;
  syncUser: (user: AuthUser, expectedEpoch?: number) => void;
  markEmailVerified: () => void;
  startVerificationCooldown: (durationMs?: number) => void;
  signOut: () => Promise<void>;
};

let initialization: Promise<void> | null = null;
let revalidationInFlight: Promise<void> | null = null;
let followupRevalidation = false;

function runInitialize(
  get: () => AuthState,
  set: (updater: (s: AuthState) => Partial<AuthState>) => void,
): Promise<void> {
  const startEpoch = get().sessionEpoch;
  initialization ??= fetchCurrentUser().then(
    (user) => {
      if (get().sessionEpoch !== startEpoch) return;
      if (isAuthSyncGuestState() || consumeOAuthFlowPending()) {
        publishAuthSyncEvent(AUTH_SYNC_EVENT.LOGIN);
      }
      set((state) => toAuthenticatedState(state, user, state.verificationCooldownUntilMs));
    },
    () => {
      if (get().sessionEpoch === startEpoch) {
        consumeOAuthFlowPending();
        set(toGuestState);
      }
    },
  );
  return initialization;
}

function runRevalidate(
  get: () => AuthState,
  set: (updater: (s: AuthState) => Partial<AuthState>) => void,
): Promise<void> {
  if (revalidationInFlight !== null) {
    followupRevalidation = true;
    return revalidationInFlight;
  }
  revalidationInFlight = (async () => {
    try {
      do {
        followupRevalidation = false;
        await runSingleRevalidation(get, set);
      } while (followupRevalidation);
    } finally {
      revalidationInFlight = null;
    }
  })();
  return revalidationInFlight;
}

function applyAuthenticated(
  get: () => AuthState,
  set: (updater: (s: AuthState) => Partial<AuthState>) => void,
  user: AuthUser,
  cooldownMs: number | null,
): void {
  const prevUserId = get().user?.userId ?? null;
  set((state) => toAuthenticatedState(state, user, cooldownMs));
  publishAuthTransition(prevUserId, user.userId);
}

export const useAuthStore = create<AuthState>()((set, get) => ({
  user: null,
  status: AUTH_STATUS.LOADING,
  sessionEpoch: 0,
  verificationCooldownUntilMs: null,
  initialize: () => runInitialize(get, set),
  revalidateSession: () => runRevalidate(get, set),
  applyRemoteLogout: (eventSeq) => {
    if (
      (eventSeq === undefined || !isLogoutEventObsolete(eventSeq)) &&
      get().status !== AUTH_STATUS.GUEST
    ) {
      set(toGuestState);
    }
  },
  signIn: async (input) => applyAuthenticated(get, set, await login(input), null),
  signUp: async (input) => {
    const user = await register(input);
    const cooldown = user.emailVerified ? null : Date.now() + EMAIL_VERIFICATION_RESEND_COOLDOWN_MS;
    applyAuthenticated(get, set, user, cooldown);
  },
  signInByPasswordLink: async (token, password) => {
    const user = await setPasswordByLink(token, password);
    applyAuthenticated(get, set, user, null);
    return user;
  },
  adoptAuthenticatedUser: (user) => applyAuthenticated(get, set, user, null),
  notifySessionReplaced: () => void publishAuthSyncEvent(AUTH_SYNC_EVENT.SESSION_REPLACED),
  syncUser: (nextUser, expectedEpoch) =>
    set((state) => applySyncedUser(state, nextUser, expectedEpoch)),
  markEmailVerified: () =>
    set((state) => ({
      user: state.user === null ? null : { ...state.user, emailVerified: true },
      verificationCooldownUntilMs: null,
    })),
  startVerificationCooldown: (durationMs = EMAIL_VERIFICATION_RESEND_COOLDOWN_MS) =>
    set({ verificationCooldownUntilMs: Date.now() + durationMs }),
  signOut: () =>
    withRefreshLock(async () => {
      await logout();
      set(toGuestState);
      publishAuthSyncEvent(AUTH_SYNC_EVENT.LOGOUT);
    }),
}));

export function resetAuthInitializationForTests(): void {
  initialization = null;
  revalidationInFlight = null;
  followupRevalidation = false;
}

registerSessionHttpHooks(
  () => useAuthStore.getState(),
  () => useAuthStore.setState(toGuestState),
);
