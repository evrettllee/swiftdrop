export type RealtimeSessionHandlers = {
  onSessionReplaced: () => void;
  onSessionOwnerChanged: () => void;
};

let handlers: RealtimeSessionHandlers | null = null;

export function registerRealtimeSessionHandlers(next: RealtimeSessionHandlers): () => void {
  handlers = next;

  return () => {
    if (handlers === next) {
      handlers = null;
    }
  };
}

export function notifyRemoteSessionReplaced(): void {
  handlers?.onSessionReplaced();
}

export function notifySessionOwnerChangedForRealtime(): void {
  handlers?.onSessionOwnerChanged();
}
