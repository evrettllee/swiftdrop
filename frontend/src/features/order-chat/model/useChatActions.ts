import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CHAT_SEND_FAILURE,
  type ChatSenderRole,
  getChatHistory,
  markChatRead,
  sendChatAttachment,
  sendChatMessage,
  toChatSendFailure,
} from '@/shared/api';
import { CHAT_TEXTS } from '../config/texts';
import { type ChatState, withMessage, withOlderPage, withReadResult } from './chat-store';

type ChatUpdate = (change: (state: ChatState) => ChatState) => void;

export function useOlderPages(
  orderId: number | null,
  nextBeforeId: number | null,
  update: ChatUpdate,
) {
  const [loadingOrderId, setLoadingOrderId] = useState<number | null>(null);
  const activeAbortRef = useRef<AbortController | null>(null);
  const isLoadingOlder = orderId !== null && loadingOrderId === orderId;

  useEffect(() => {
    return () => {
      activeAbortRef.current?.abort();
      activeAbortRef.current = null;
    };
  }, [orderId]);

  const loadOlder = useCallback(async (): Promise<void> => {
    if (orderId === null || nextBeforeId === null || activeAbortRef.current !== null) {
      return;
    }

    const controller = new AbortController();
    activeAbortRef.current = controller;
    setLoadingOrderId(orderId);

    try {
      const page = await getChatHistory(
        orderId,
        { beforeId: nextBeforeId },
        { signal: controller.signal },
      );
      if (!controller.signal.aborted) {
        update((state) => withOlderPage(state, page));
      }
    } catch {
      return;
    } finally {
      if (activeAbortRef.current === controller) {
        activeAbortRef.current = null;
        setLoadingOrderId((previous) => (previous === orderId ? null : previous));
      }
    }
  }, [orderId, nextBeforeId, update]);

  return { isLoadingOlder, loadOlder };
}

type ScopedError = { orderId: number | null; message: string } | null;

async function submitChatPayload(orderId: number, trimmed: string, files: readonly File[]) {
  return files.length > 0
    ? sendChatAttachment(orderId, files, trimmed)
    : sendChatMessage(orderId, trimmed);
}

function handleSendFailure(
  error: unknown,
  orderId: number,
  onConflict: () => void,
  setSendErrorState: (next: ScopedError) => void,
): void {
  const failure = toChatSendFailure(error);

  if (failure?.kind === CHAT_SEND_FAILURE.CONFLICT || failure?.kind === CHAT_SEND_FAILURE.NETWORK) {
    onConflict();
  }

  setSendErrorState({ orderId, message: failure?.message ?? CHAT_TEXTS.SEND_FAILED });
}

export function useChatSending(
  orderId: number | null,
  ownRole: ChatSenderRole,
  update: ChatUpdate,
  onConflict: () => void,
) {
  const [isSending, setIsSending] = useState(false);
  const [sendErrorState, setSendErrorState] = useState<ScopedError>(null);
  const isSendingRef = useRef(false);
  const activeOrderRef = useRef(orderId);

  useEffect(() => {
    activeOrderRef.current = orderId;
  }, [orderId]);

  const sendError = sendErrorState?.orderId === orderId ? sendErrorState.message : null;
  const clearSendError = useCallback(() => setSendErrorState(null), []);

  const send = useCallback(
    async (content: string, files: readonly File[] = []): Promise<boolean> => {
      if (orderId === null || isSendingRef.current) {
        return false;
      }
      const trimmed = content.trim();
      if (trimmed.length === 0 && files.length === 0) {
        setSendErrorState({ orderId, message: CHAT_TEXTS.ERROR_EMPTY_MESSAGE });
        return false;
      }

      isSendingRef.current = true;
      setIsSending(true);
      setSendErrorState(null);
      try {
        const message = await submitChatPayload(orderId, trimmed, files);
        if (activeOrderRef.current === orderId) {
          update((state) => withMessage(state, message, ownRole));
        }
        return true;
      } catch (error) {
        if (activeOrderRef.current === orderId) {
          handleSendFailure(error, orderId, onConflict, setSendErrorState);
        }
        return false;
      } finally {
        isSendingRef.current = false;
        setIsSending(false);
      }
    },
    [orderId, ownRole, update, onConflict],
  );

  return { isSending, sendError, clearSendError, send };
}

export function useChatReadMarking(
  orderId: number | null,
  ownRole: ChatSenderRole,
  update: ChatUpdate,
) {
  return useCallback(
    async (upToMessageId: number): Promise<void> => {
      if (orderId === null) {
        return;
      }

      try {
        const { unreadCount } = await markChatRead(orderId, upToMessageId);
        update((state) => withReadResult(state, upToMessageId, unreadCount, ownRole));
      } catch {
        return;
      }
    },
    [orderId, ownRole, update],
  );
}
