import {
  AUTH_STATUS,
  AUTH_SYNC_EVENT,
  notifyRemoteSessionReplaced,
  subscribeAuthSync,
  useAuthStore,
} from '@/shared/session';

const REVALIDATE_MIN_INTERVAL_MS = 1000;

let activeCleanup: (() => void) | null = null;

function handleAuthSyncEvent(
  type: (typeof AUTH_SYNC_EVENT)[keyof typeof AUTH_SYNC_EVENT],
  seq: number,
): void {
  const store = useAuthStore.getState();
  if (type === AUTH_SYNC_EVENT.LOGOUT || type === AUTH_SYNC_EVENT.SESSION_EXPIRED) {
    store.applyRemoteLogout(seq);
    return;
  }
  if (type === AUTH_SYNC_EVENT.SESSION_REPLACED) {
    notifyRemoteSessionReplaced();
  }
  void store.revalidateSession({ source: 'sync' });
}

function bindResumeListeners(onResume: () => void): () => void {
  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') onResume();
  };
  const onPageShow = (event: PageTransitionEvent) => {
    if (event.persisted) onResume();
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('focus', onResume);
  }
  return () => {
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('focus', onResume);
    }
  };
}

export function bindAuthSyncToSession(): () => void {
  if (activeCleanup !== null) return activeCleanup;
  let lastRevalidateAt = 0;

  const maybeRevalidateOnResume = () => {
    const { status, revalidateSession } = useAuthStore.getState();
    const now = Date.now();
    if (status === AUTH_STATUS.LOADING || now - lastRevalidateAt < REVALIDATE_MIN_INTERVAL_MS) {
      return;
    }
    lastRevalidateAt = now;
    void revalidateSession({ source: 'resume' });
  };

  const unsubscribeSync = subscribeAuthSync((event) => handleAuthSyncEvent(event.type, event.seq));
  const unsubscribeResume = bindResumeListeners(maybeRevalidateOnResume);

  const cleanup = () => {
    unsubscribeSync();
    unsubscribeResume();
    if (activeCleanup === cleanup) activeCleanup = null;
  };
  activeCleanup = cleanup;
  return cleanup;
}
