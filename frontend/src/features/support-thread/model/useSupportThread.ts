import { useCallback, useEffect, useRef, useState } from 'react';
import { onTypedSocketEvent, SOCKET_EVENTS, SUPPORT_READ_BY } from '@/shared/realtime';
import { SUPPORT_SIDE, type SupportMessage, type SupportSide } from '@/shared/support-api';
import { markOwnMessagesRead, mergeMessages } from '../lib/messages';
import {
  type SupportThreadData,
  type ThreadUpdate,
  useFirstSupportPage,
  useLoadOlderSupportMessages,
} from './useSupportThreadLoader';

function emptyThread(ticketId: number): SupportThreadData {
  return { ticketId, items: [], nextCursor: null, isLoaded: false, isLoadingOlder: false };
}

const READER_OF_OWN: Record<SupportSide, string> = {
  [SUPPORT_SIDE.STAFF]: SUPPORT_READ_BY.AUTHOR,
  [SUPPORT_SIDE.AUTHOR]: SUPPORT_READ_BY.STAFF,
};

function useThreadEvents(side: SupportSide, ticketId: number, update: ThreadUpdate) {
  useEffect(() => {
    const stopMessages = onTypedSocketEvent(SOCKET_EVENTS.SUPPORT_MESSAGE, (payload) => {
      if (payload.ticketId === ticketId) {
        update((thread) => ({ ...thread, items: mergeMessages(thread.items, [payload.message]) }));
      }
    });
    const stopRead = onTypedSocketEvent(SOCKET_EVENTS.SUPPORT_READ, (payload) => {
      if (payload.ticketId === ticketId && payload.by === READER_OF_OWN[side]) {
        update((thread) => ({ ...thread, items: markOwnMessagesRead(thread.items, side) }));
      }
    });

    return () => {
      stopMessages();
      stopRead();
    };
  }, [side, ticketId, update]);
}

function useBaselineMaxMessageId(items: readonly SupportMessage[]): () => number {
  const ref = useRef(items);
  useEffect(() => {
    ref.current = items;
  }, [items]);
  return useCallback(
    () => (ref.current.length > 0 ? Math.max(...ref.current.map((item) => item.id)) : 0),
    [],
  );
}

export function useSupportThread(side: SupportSide, ticketId: number, joins: number) {
  const [thread, setThread] = useState<SupportThreadData>(() => emptyThread(ticketId));
  const current = thread.ticketId === ticketId ? thread : emptyThread(ticketId);
  const getBaselineMaxId = useBaselineMaxMessageId(current.items);
  const rejoins = Math.max(joins - 1, 0);

  const update = useCallback(
    (change: (value: SupportThreadData) => SupportThreadData) =>
      setThread((previous) =>
        change(previous.ticketId === ticketId ? previous : emptyThread(ticketId)),
      ),
    [ticketId],
  );

  useFirstSupportPage(side, ticketId, rejoins, getBaselineMaxId, update);
  useThreadEvents(side, ticketId, update);

  const loadOlder = useLoadOlderSupportMessages(
    side,
    ticketId,
    current.nextCursor,
    current.isLoadingOlder,
    update,
  );

  const add = useCallback(
    (message: SupportMessage) =>
      update((value) => ({ ...value, items: mergeMessages(value.items, [message]) })),
    [update],
  );

  return {
    side,
    messages: current.items,
    isLoaded: current.isLoaded,
    hasOlder: current.nextCursor !== null,
    isLoadingOlder: current.isLoadingOlder,
    loadOlder,
    add,
  };
}

export type SupportThread = ReturnType<typeof useSupportThread>;
