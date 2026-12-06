import {
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  type ChatAttachmentDraft,
  createChatAttachmentDraft,
  revokeChatAttachmentDraft,
  revokeChatAttachmentDrafts,
  validateChatAttachmentBatch,
} from './chat-attachment';

type ComposerDraftState = {
  orderId: number | null;
  text: string;
  drafts: ChatAttachmentDraft[];
  attachError: string | null;
};

function baseDraftState(prev: ComposerDraftState, orderId: number | null): ComposerDraftState {
  return prev.orderId === orderId ? prev : { orderId, text: '', drafts: [], attachError: null };
}

function clearActiveDrafts(draftsRef: MutableRefObject<ChatAttachmentDraft[]>): void {
  revokeChatAttachmentDrafts(draftsRef.current);
  draftsRef.current = [];
}

function useOrderDraftSync(
  orderId: number | null,
  activeOrderRef: MutableRefObject<number | null>,
  activeDraftsRef: MutableRefObject<ChatAttachmentDraft[]>,
): void {
  useEffect(() => {
    activeOrderRef.current = orderId;
    clearActiveDrafts(activeDraftsRef);
  }, [orderId, activeOrderRef, activeDraftsRef]);

  useEffect(() => {
    return () => clearActiveDrafts(activeDraftsRef);
  }, [activeDraftsRef]);
}

async function validateForOrder(
  orderId: number | null,
  activeOrderRef: MutableRefObject<number | null>,
  activeDraftsRef: MutableRefObject<ChatAttachmentDraft[]>,
  files: readonly File[],
): Promise<{ ok: true } | { ok: false; stale: boolean; error?: string }> {
  const firstCheck = await validateChatAttachmentBatch(activeDraftsRef.current, files);
  if (activeOrderRef.current !== orderId) {
    return { ok: false, stale: true };
  }
  if (!firstCheck.ok) {
    return { ok: false, stale: false, error: firstCheck.error };
  }
  const recheck = await validateChatAttachmentBatch(activeDraftsRef.current, files);
  if (activeOrderRef.current !== orderId) {
    return { ok: false, stale: true };
  }
  return recheck.ok ? { ok: true } : { ok: false, stale: false, error: recheck.error };
}

function useFilesPicker(
  orderId: number | null,
  activeOrderRef: MutableRefObject<number | null>,
  activeDraftsRef: MutableRefObject<ChatAttachmentDraft[]>,
  setState: Dispatch<SetStateAction<ComposerDraftState>>,
) {
  return useCallback(
    async (files: readonly File[]): Promise<boolean> => {
      if (files.length === 0) {
        return false;
      }
      const targetOrderId = orderId;
      const check = await validateForOrder(targetOrderId, activeOrderRef, activeDraftsRef, files);
      if (!check.ok) {
        if (!check.stale) {
          setState((prev) => ({
            ...baseDraftState(prev, targetOrderId),
            attachError: check.error ?? null,
          }));
        }
        return false;
      }
      const nextDrafts = files.map((file) => createChatAttachmentDraft(file));
      if (activeOrderRef.current !== targetOrderId) {
        revokeChatAttachmentDrafts(nextDrafts);
        return false;
      }
      const combined = [...activeDraftsRef.current, ...nextDrafts];
      activeDraftsRef.current = combined;
      setState((prev) => ({
        ...baseDraftState(prev, targetOrderId),
        drafts: combined,
        attachError: null,
      }));
      return true;
    },
    [orderId, activeOrderRef, activeDraftsRef, setState],
  );
}

export function useAttachmentDraft(orderId: number | null) {
  const [state, setState] = useState<ComposerDraftState>({
    orderId,
    text: '',
    drafts: [],
    attachError: null,
  });
  const activeOrderRef = useRef(orderId);
  const activeDraftsRef = useRef<ChatAttachmentDraft[]>([]);

  useOrderDraftSync(orderId, activeOrderRef, activeDraftsRef);

  const current = baseDraftState(state, orderId);
  const setText = useCallback(
    (nextText: string) =>
      setState((prev) => ({ ...baseDraftState(prev, orderId), text: nextText, attachError: null })),
    [orderId],
  );
  const selectFiles = useFilesPicker(orderId, activeOrderRef, activeDraftsRef, setState);
  const removeAttachment = useCallback(
    (id: string) => {
      const removed = activeDraftsRef.current.find((item) => item.id === id) ?? null;
      const nextDrafts = activeDraftsRef.current.filter((item) => item.id !== id);
      revokeChatAttachmentDraft(removed);
      activeDraftsRef.current = nextDrafts;
      setState((prev) => ({
        ...baseDraftState(prev, orderId),
        drafts: nextDrafts,
        attachError: null,
      }));
    },
    [orderId],
  );
  const clearAfterSend = useCallback((sentOrderId: number | null) => {
    if (activeOrderRef.current !== sentOrderId) {
      return;
    }
    clearActiveDrafts(activeDraftsRef);
    setState({ orderId: sentOrderId, text: '', drafts: [], attachError: null });
  }, []);

  return {
    text: current.text,
    drafts: current.drafts,
    attachError: current.attachError,
    setText,
    selectFiles,
    removeAttachment,
    clearAfterSend,
  };
}
