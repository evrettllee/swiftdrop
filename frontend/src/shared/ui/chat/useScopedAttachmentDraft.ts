import {
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { AttachmentPolicy } from '@/shared/config';
import {
  type AttachmentDraft,
  type AttachmentValidationTexts,
  createAttachmentDraft,
  revokeAttachmentDraft,
  revokeAttachmentDrafts,
  validateAttachmentBatch,
} from './attachment-policy';

export type DraftScopeKey = string | number | null;
type DraftState = {
  scopeKey: DraftScopeKey;
  text: string;
  drafts: AttachmentDraft[];
  attachError: string | null;
};

function baseDraftState(prev: DraftState, scopeKey: DraftScopeKey): DraftState {
  return prev.scopeKey === scopeKey ? prev : { scopeKey, text: '', drafts: [], attachError: null };
}

function clearActiveDrafts(draftsRef: MutableRefObject<AttachmentDraft[]>): void {
  revokeAttachmentDrafts(draftsRef.current);
  draftsRef.current = [];
}

function useScopeDraftSync(
  scopeKey: DraftScopeKey,
  activeScopeRef: MutableRefObject<DraftScopeKey>,
  activeDraftsRef: MutableRefObject<AttachmentDraft[]>,
): void {
  useEffect(() => {
    activeScopeRef.current = scopeKey;
    clearActiveDrafts(activeDraftsRef);
  }, [scopeKey, activeScopeRef, activeDraftsRef]);

  useEffect(() => () => clearActiveDrafts(activeDraftsRef), [activeDraftsRef]);
}

async function pickValidFiles(
  scopeKey: DraftScopeKey,
  activeScopeRef: MutableRefObject<DraftScopeKey>,
  activeDraftsRef: MutableRefObject<AttachmentDraft[]>,
  files: readonly File[],
  policy: AttachmentPolicy,
  texts: AttachmentValidationTexts,
  setState: Dispatch<SetStateAction<DraftState>>,
): Promise<boolean> {
  if (files.length === 0) {
    return false;
  }
  const check = await validateAttachmentBatch(activeDraftsRef.current, files, policy, texts);
  if (activeScopeRef.current !== scopeKey) {
    return false;
  }
  if (!check.ok) {
    setState((prev) => ({ ...baseDraftState(prev, scopeKey), attachError: check.error }));
    return false;
  }
  const recheck = await validateAttachmentBatch(activeDraftsRef.current, files, policy, texts);
  if (activeScopeRef.current !== scopeKey) {
    return false;
  }
  if (!recheck.ok) {
    setState((prev) => ({ ...baseDraftState(prev, scopeKey), attachError: recheck.error }));
    return false;
  }
  const nextDrafts = files.map((file) => createAttachmentDraft(file));
  if (activeScopeRef.current !== scopeKey) {
    revokeAttachmentDrafts(nextDrafts);
    return false;
  }
  const combined = [...activeDraftsRef.current, ...nextDrafts];
  activeDraftsRef.current = combined;
  setState((prev) => ({ ...baseDraftState(prev, scopeKey), drafts: combined, attachError: null }));
  return true;
}

function removeActiveDraft(
  scopeKey: DraftScopeKey,
  id: string,
  activeDraftsRef: MutableRefObject<AttachmentDraft[]>,
  setState: Dispatch<SetStateAction<DraftState>>,
): void {
  const removed = activeDraftsRef.current.find((item) => item.id === id) ?? null;
  const nextDrafts = activeDraftsRef.current.filter((item) => item.id !== id);
  revokeAttachmentDraft(removed);
  activeDraftsRef.current = nextDrafts;
  setState((prev) => ({
    ...baseDraftState(prev, scopeKey),
    drafts: nextDrafts,
    attachError: null,
  }));
}

export function useScopedAttachmentDraft(
  scopeKey: DraftScopeKey,
  policy: AttachmentPolicy,
  texts: AttachmentValidationTexts,
) {
  const [state, setState] = useState<DraftState>({
    scopeKey,
    text: '',
    drafts: [],
    attachError: null,
  });
  const activeScopeRef = useRef(scopeKey);
  const activeDraftsRef = useRef<AttachmentDraft[]>([]);

  useScopeDraftSync(scopeKey, activeScopeRef, activeDraftsRef);

  const current = baseDraftState(state, scopeKey);
  const setText = useCallback(
    (nextText: string) =>
      setState((prev) => ({
        ...baseDraftState(prev, scopeKey),
        text: nextText,
        attachError: null,
      })),
    [scopeKey],
  );
  const selectFiles = useCallback(
    (files: readonly File[]) =>
      pickValidFiles(scopeKey, activeScopeRef, activeDraftsRef, files, policy, texts, setState),
    [scopeKey, policy, texts],
  );
  const removeAttachment = useCallback(
    (id: string) => removeActiveDraft(scopeKey, id, activeDraftsRef, setState),
    [scopeKey],
  );
  const clearAfterSend = useCallback((sentScope: DraftScopeKey) => {
    if (activeScopeRef.current !== sentScope) {
      return;
    }
    clearActiveDrafts(activeDraftsRef);
    setState({ scopeKey: sentScope, text: '', drafts: [], attachError: null });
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
