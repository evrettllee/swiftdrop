import { z } from 'zod';

export const AUTH_SYNC_CHANNEL_NAME = 'swiftdrop-auth-sync';
export const AUTH_SYNC_EVENT_STORAGE_KEY = 'swiftdrop:auth-sync-event';
export const AUTH_SYNC_STATE_STORAGE_KEY = 'swiftdrop:auth-sync-state';
export const OAUTH_PENDING_STORAGE_KEY = 'swiftdrop:oauth-pending';
export const MAX_TRACKED_SENDERS = 32;

export const AUTH_SYNC_EVENT = {
  LOGIN: 'login',
  LOGOUT: 'logout',
  SESSION_EXPIRED: 'session_expired',
  SESSION_REPLACED: 'session_replaced',
  ACCOUNT_CHANGED: 'account_changed',
} as const;

export type AuthSyncEventType = (typeof AUTH_SYNC_EVENT)[keyof typeof AUTH_SYNC_EVENT];

export const AUTH_SYNC_STATE = {
  AUTH: 'auth',
  GUEST: 'guest',
} as const;

export type AuthSyncStateKind = (typeof AUTH_SYNC_STATE)[keyof typeof AUTH_SYNC_STATE];

export const authSyncEventSchema = z.strictObject({
  type: z.enum([
    AUTH_SYNC_EVENT.LOGIN,
    AUTH_SYNC_EVENT.LOGOUT,
    AUTH_SYNC_EVENT.SESSION_EXPIRED,
    AUTH_SYNC_EVENT.SESSION_REPLACED,
    AUTH_SYNC_EVENT.ACCOUNT_CHANGED,
  ]),
  senderId: z.string().min(1).max(64),
  seq: z.number().int().positive(),
  at: z.number().int().positive(),
});

export type AuthSyncEvent = z.infer<typeof authSyncEventSchema>;

export const authSyncStateSchema = z.strictObject({
  state: z.enum([AUTH_SYNC_STATE.AUTH, AUTH_SYNC_STATE.GUEST]),
  seq: z.number().int().nonnegative(),
  at: z.number().int().positive(),
});

export type AuthSyncState = z.infer<typeof authSyncStateSchema>;

export function toSyncStateKind(type: AuthSyncEventType): AuthSyncStateKind {
  return type === AUTH_SYNC_EVENT.LOGOUT || type === AUTH_SYNC_EVENT.SESSION_EXPIRED
    ? AUTH_SYNC_STATE.GUEST
    : AUTH_SYNC_STATE.AUTH;
}

export function getSafeLocalStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !('localStorage' in window)) {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
}

export function getSafeSessionStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !('sessionStorage' in window)) {
      return null;
    }
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function readAuthSyncState(): AuthSyncState | null {
  const storage = getSafeLocalStorage();
  if (storage === null) {
    return null;
  }
  try {
    const raw = storage.getItem(AUTH_SYNC_STATE_STORAGE_KEY);
    if (raw === null) {
      return null;
    }
    const parsed = authSyncStateSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function writeAuthSyncState(next: AuthSyncState): boolean {
  const storage = getSafeLocalStorage();
  if (storage === null) {
    return false;
  }
  try {
    storage.setItem(AUTH_SYNC_STATE_STORAGE_KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

export function parseAuthSyncEvent(raw: unknown): AuthSyncEvent | null {
  const parsed = authSyncEventSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export function createSyncTabId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tab-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function markOAuthFlowStarted(): void {
  const storage = getSafeSessionStorage();
  if (storage === null) {
    return;
  }
  try {
    storage.setItem(OAUTH_PENDING_STORAGE_KEY, '1');
  } catch {
    void 0;
  }
}

export function consumeOAuthFlowPending(): boolean {
  const storage = getSafeSessionStorage();
  if (storage === null) {
    return false;
  }
  try {
    const pending = storage.getItem(OAUTH_PENDING_STORAGE_KEY) === '1';
    if (pending) {
      storage.removeItem(OAUTH_PENDING_STORAGE_KEY);
    }
    return pending;
  } catch {
    return false;
  }
}
