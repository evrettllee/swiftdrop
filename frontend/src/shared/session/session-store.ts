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
  verificationCooldownUntilMs: number | null;
  initialize: () => Promise<void>;
  signIn: (input: LoginInput) => Promise<void>;
  signUp: (input: RegisterInput) => Promise<void>;
  signInByPasswordLink: (token: string, password: string) => Promise<AuthUser>;
  markEmailVerified: () => void;
  startVerificationCooldown: (durationMs?: number) => void;
  signOut: () => Promise<void>;
};

let initialization: Promise<void> | null = null;

export const useAuthStore = create<AuthState>()((set) => ({
  user: null,
  status: AUTH_STATUS.LOADING,
  verificationCooldownUntilMs: null,

  initialize: () => {
    initialization ??= (async () => {
      try {
        const user = await fetchCurrentUser();
        set({ user, status: AUTH_STATUS.AUTHENTICATED });
      } catch {
        set({ user: null, status: AUTH_STATUS.GUEST, verificationCooldownUntilMs: null });
      }
    })();

    return initialization;
  },

  signIn: async (input) => {
    const user = await login(input);
    set({ user, status: AUTH_STATUS.AUTHENTICATED, verificationCooldownUntilMs: null });
  },

  signUp: async (input) => {
    const user = await register(input);
    set({
      user,
      status: AUTH_STATUS.AUTHENTICATED,
      verificationCooldownUntilMs: user.emailVerified
        ? null
        : Date.now() + EMAIL_VERIFICATION_RESEND_COOLDOWN_MS,
    });
  },

  signInByPasswordLink: async (token, password) => {
    const user = await setPasswordByLink(token, password);
    set({ user, status: AUTH_STATUS.AUTHENTICATED, verificationCooldownUntilMs: null });

    return user;
  },

  markEmailVerified: () =>
    set((state) => ({
      user: state.user === null ? null : { ...state.user, emailVerified: true },
      verificationCooldownUntilMs: null,
    })),

  startVerificationCooldown: (durationMs = EMAIL_VERIFICATION_RESEND_COOLDOWN_MS) =>
    set({ verificationCooldownUntilMs: Date.now() + durationMs }),

  signOut: async () => {
    try {
      await logout();
    } finally {
      set({ user: null, status: AUTH_STATUS.GUEST, verificationCooldownUntilMs: null });
    }
  },
}));

setSessionExpiredHandler(() => {
  useAuthStore.setState({
    user: null,
    status: AUTH_STATUS.GUEST,
    verificationCooldownUntilMs: null,
  });
});
