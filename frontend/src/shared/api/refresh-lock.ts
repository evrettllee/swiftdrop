import { REFRESH_LOCK_NAME } from './request-config';

export const REFRESH_RESULT = {
  REFRESHED: 'refreshed',
  UNAUTHORIZED: 'unauthorized',
  NETWORK_ERROR: 'network_error',
  STALE: 'stale',
} as const;

export type RefreshResult = (typeof REFRESH_RESULT)[keyof typeof REFRESH_RESULT];

export type HttpSessionGuard = {
  getEpoch: () => number;
  getSyncSeq: () => number;
  isRefreshBlocked: () => boolean;
};

const DEFAULT_GUARD: HttpSessionGuard = {
  getEpoch: () => 0,
  getSyncSeq: () => 0,
  isRefreshBlocked: () => false,
};

let activeGuard: HttpSessionGuard = DEFAULT_GUARD;

export function setHttpSessionGuard(guard: HttpSessionGuard | null): void {
  activeGuard = guard ?? DEFAULT_GUARD;
}

export function getHttpSessionGuard(): HttpSessionGuard {
  return activeGuard;
}

export function isSessionGuardValid(expectedEpoch: number, expectedSyncSeq: number): boolean {
  return (
    activeGuard.getEpoch() === expectedEpoch &&
    activeGuard.getSyncSeq() === expectedSyncSeq &&
    !activeGuard.isRefreshBlocked()
  );
}

export function withRefreshLock<T>(task: () => Promise<T>): Promise<T> {
  return typeof navigator !== 'undefined' && 'locks' in navigator
    ? navigator.locks.request(REFRESH_LOCK_NAME, task)
    : task();
}
