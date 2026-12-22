import {
  AUTH_SYNC_CHANNEL_NAME,
  AUTH_SYNC_EVENT,
  AUTH_SYNC_EVENT_STORAGE_KEY,
  AUTH_SYNC_STATE,
  type AuthSyncEvent,
  type AuthSyncEventType,
  consumeOAuthFlowPending,
  createSyncTabId,
  getSafeLocalStorage,
  markOAuthFlowStarted,
  MAX_TRACKED_SENDERS,
  parseAuthSyncEvent,
  readAuthSyncState,
  toSyncStateKind,
  writeAuthSyncState,
} from './auth-sync-protocol';

export {
  AUTH_SYNC_EVENT,
  consumeOAuthFlowPending,
  markOAuthFlowStarted,
  type AuthSyncEvent,
  type AuthSyncEventType,
};

type AuthSyncListener = (event: AuthSyncEvent) => void;

const tabId = createSyncTabId();
const seenSeqBySender = new Map<string, number>();
let channel: BroadcastChannel | null = null;
let activeListener: AuthSyncListener | null = null;
let storageListener: ((event: StorageEvent) => void) | null = null;
let localSeq = 0;

function rememberSenderSeq(senderId: string, seq: number): boolean {
  const previous = seenSeqBySender.get(senderId);
  if (previous !== undefined && seq <= previous) return false;
  seenSeqBySender.delete(senderId);
  seenSeqBySender.set(senderId, seq);
  if (seenSeqBySender.size > MAX_TRACKED_SENDERS) {
    const oldest = seenSeqBySender.keys().next().value;
    if (oldest !== undefined) seenSeqBySender.delete(oldest);
  }
  return true;
}

function dispatchIncoming(raw: unknown): void {
  const event = parseAuthSyncEvent(raw);
  if (event === null || event.senderId === tabId || !rememberSenderSeq(event.senderId, event.seq)) {
    return;
  }
  if (event.seq > localSeq) localSeq = event.seq;
  activeListener?.(event);
}

function ensureChannel(): BroadcastChannel | null {
  if (channel !== null || typeof BroadcastChannel === 'undefined') return channel;
  try {
    channel = new BroadcastChannel(AUTH_SYNC_CHANNEL_NAME);
    channel.addEventListener('message', (message: MessageEvent<unknown>) => {
      dispatchIncoming(message.data);
    });
    return channel;
  } catch {
    return null;
  }
}

export function getCurrentAuthSyncSeq(): number {
  return Math.max(localSeq, readAuthSyncState()?.seq ?? 0);
}

export function isAuthSyncGuestState(): boolean {
  return readAuthSyncState()?.state === AUTH_SYNC_STATE.GUEST;
}

export function isLogoutEventObsolete(eventSeq: number): boolean {
  const latest = readAuthSyncState();
  return latest !== null && latest.state === AUTH_SYNC_STATE.AUTH && latest.seq > eventSeq;
}

export function markSyncStateAuthenticated(): void {
  const seq = getCurrentAuthSyncSeq() + 1;
  localSeq = seq;
  writeAuthSyncState({ state: AUTH_SYNC_STATE.AUTH, seq, at: Date.now() });
}

export function publishAuthSyncEvent(type: AuthSyncEventType): AuthSyncEvent {
  const seq = getCurrentAuthSyncSeq() + 1;
  const at = Date.now();
  localSeq = seq;
  const event: AuthSyncEvent = { type, senderId: tabId, seq, at };
  writeAuthSyncState({ state: toSyncStateKind(type), seq, at });

  const activeChannel = ensureChannel();
  if (activeChannel !== null) {
    try {
      activeChannel.postMessage(event);
    } catch {
      void 0;
    }
    return event;
  }

  try {
    getSafeLocalStorage()?.setItem(AUTH_SYNC_EVENT_STORAGE_KEY, JSON.stringify(event));
  } catch {
    void 0;
  }
  return event;
}

function closeTransport(): void {
  if (storageListener !== null && typeof window !== 'undefined') {
    window.removeEventListener('storage', storageListener);
    storageListener = null;
  }
  if (channel !== null) {
    channel.close();
    channel = null;
  }
}

export function subscribeAuthSync(listener: AuthSyncListener): () => void {
  activeListener = listener;
  const activeChannel = ensureChannel();
  if (activeChannel === null && storageListener === null && typeof window !== 'undefined') {
    storageListener = (storageEvent: StorageEvent) => {
      if (storageEvent.key !== AUTH_SYNC_EVENT_STORAGE_KEY || storageEvent.newValue === null)
        return;
      try {
        dispatchIncoming(JSON.parse(storageEvent.newValue));
      } catch {
        void 0;
      }
    };
    window.addEventListener('storage', storageListener);
  }
  return () => {
    if (activeListener === listener) activeListener = null;
    closeTransport();
  };
}

export function resetAuthSyncForTests(): void {
  seenSeqBySender.clear();
  localSeq = 0;
  activeListener = null;
  closeTransport();
}
