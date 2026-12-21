import { create } from 'zustand';
import { setSessionExpiredHandler } from '@/shared/api';
import { MS_PER_SECOND } from '@/shared/config';
import { AUTH_STATUS, type AuthStatus } from './auth-status';
import type { AuthUser, LoginInput, RegisterInput } from './auth-user';
import { fetchCurrentUser, login, logout, register, setPasswordByLink } from './session-api';

const RESEND_COOLDOWN_SECONDS = 60;
export const EMAIL_VERIFICATION_RESEND_COOLDOWN_MS = RESEND_COOLDOWN_SECONDS * MS_PER_SECOND;

type AuthState = {
  user: AuthUser | null;
  status: AuthStatus;
  sessionEpoch: number;
  verificationCooldownUntilMs: number | null;
  initialize: () => Promise<void>;
  signIn: (input: LoginInput) => Promise<void>;
  signUp: (input: RegisterInput) => Promise<void>;
  signInByPasswordLink: (token: string, password: string) => Promise<AuthUser>;
  adoptAuthenticatedUser: (user: AuthUser) => void;
  syncUser: (user: AuthUser, expectedEpoch?: number) => void;
  markEmailVerified: () => void;
  startVerificationCooldown: (durationMs?: number) => void;
  signOut: () => Promise<void>;
};

const GUEST_STATE = {
  user: null,
  status: AUTH_STATUS.GUEST,
  verificationCooldownUntilMs: null,
} as const;

function applySyncedUser(
  state: AuthState,
  nextUser: AuthUser,
  expectedEpoch?: number,
): Partial<AuthState> {
  if (expectedEpoch !== undefined && state.sessionEpoch !== expectedEpoch) {
    return state;
  }

  if (state.user === null || state.user.userId !== nextUser.userId) {
    return state;
  }

  return {
    user: nextUser,
    verificationCooldownUntilMs: nextUser.emailVerified ? null : state.verificationCooldownUntilMs,
  };
}

let initialization: Promise<void> | null = null;

function toAuthenticatedState(
  state: AuthState,
  user: AuthUser,
  cooldownMs: number | null,
): Partial<AuthState> {
  return {
    user,
    status: AUTH_STATUS.AUTHENTICATED,
    verificationCooldownUntilMs: cooldownMs,
    sessionEpoch: state.sessionEpoch + 1,
  };
}

function toGuestState(state: AuthState): Partial<AuthState> {
  return { ...GUEST_STATE, sessionEpoch: state.sessionEpoch + 1 };
}

export const useAuthStore = create<AuthState>()((set) => ({
  user: null,
  status: AUTH_STATUS.LOADING,
  sessionEpoch: 0,
  verificationCooldownUntilMs: null,
  initialize: () => {
    initialization ??= fetchCurrentUser().then(
      (user) =>
        set((state) => toAuthenticatedState(state, user, state.verificationCooldownUntilMs)),
      () => set(toGuestState),
    );
    return initialization;
  },
  signIn: async (input) => {
    const user = await login(input);
    set((state) => toAuthenticatedState(state, user, null));
  },
  signUp: async (input) => {
    const user = await register(input);
    const cooldown = user.emailVerified ? null : Date.now() + EMAIL_VERIFICATION_RESEND_COOLDOWN_MS;
    set((state) => toAuthenticatedState(state, user, cooldown));
  },
  signInByPasswordLink: async (token, password) => {
    const user = await setPasswordByLink(token, password);
    set((state) => toAuthenticatedState(state, user, null));
    return user;
  },
  adoptAuthenticatedUser: (user) => {
    set((state) => toAuthenticatedState(state, user, null));
  },
  syncUser: (nextUser, expectedEpoch) =>
    set((state) => applySyncedUser(state, nextUser, expectedEpoch)),
  markEmailVerified: () =>
    set((state) => ({
      user: state.user === null ? null : { ...state.user, emailVerified: true },
      verificationCooldownUntilMs: null,
    })),
  startVerificationCooldown: (durationMs = EMAIL_VERIFICATION_RESEND_COOLDOWN_MS) =>
    set({ verificationCooldownUntilMs: Date.now() + durationMs }),
  signOut: async () => {
    await logout();
    set(toGuestState);
  },
}));

setSessionExpiredHandler(() => {
  useAuthStore.setState(toGuestState);
});
