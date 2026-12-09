import { type RefObject, useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import type { AttachmentPolicy } from '@/shared/config';
import { useAuthStore } from '@/shared/session';
import {
  type AttachmentValidationTexts,
  createAttachmentDraft,
  revokeAttachmentDrafts,
  validateAttachmentBatch,
} from '@/shared/ui/chat';
import { EMPTY_SUPPORT_DRAFT, supportDraftStore } from './support-draft-store';

function isScopeAndEpochActive(
  scopeRef: RefObject<string>,
  scopeKey: string,
  epoch: number,
): boolean {
  return scopeRef.current === scopeKey && useAuthStore.getState().sessionEpoch === epoch;
}

async function selectSupportFiles(
  scopeKey: string,
  activeScopeRef: RefObject<string>,
  files: readonly File[],
  policy: AttachmentPolicy,
  texts: AttachmentValidationTexts,
): Promise<boolean> {
  if (files.length === 0) return false;
  const startEpoch = useAuthStore.getState().sessionEpoch;
  supportDraftStore.syncSessionEpoch(startEpoch);

  const initialDrafts = supportDraftStore.getSnapshot(scopeKey).drafts;
  const firstCheck = await validateAttachmentBatch(initialDrafts, files, policy, texts);
  if (!isScopeAndEpochActive(activeScopeRef, scopeKey, startEpoch)) return false;
  if (!firstCheck.ok) {
    supportDraftStore.setAttachError(scopeKey, firstCheck.error);
    return false;
  }

  const latestDrafts = supportDraftStore.getSnapshot(scopeKey).drafts;
  const secondCheck = await validateAttachmentBatch(latestDrafts, files, policy, texts);
  if (!isScopeAndEpochActive(activeScopeRef, scopeKey, startEpoch)) return false;
  if (!secondCheck.ok) {
    supportDraftStore.setAttachError(scopeKey, secondCheck.error);
    return false;
  }

  const nextDrafts = files.map((file) => createAttachmentDraft(file));
  if (!isScopeAndEpochActive(activeScopeRef, scopeKey, startEpoch)) {
    revokeAttachmentDrafts(nextDrafts);
    return false;
  }

  supportDraftStore.appendDrafts(scopeKey, nextDrafts);
  return true;
}

export function usePersistentSupportDraft(
  scopeKey: string,
  policy: AttachmentPolicy,
  texts: AttachmentValidationTexts,
) {
  const sessionEpoch = useAuthStore((state) => state.sessionEpoch);
  const activeScopeRef = useRef(scopeKey);

  useEffect(() => {
    activeScopeRef.current = scopeKey;
    supportDraftStore.syncSessionEpoch(sessionEpoch);
  }, [scopeKey, sessionEpoch]);

  const snapshot = useSyncExternalStore(
    supportDraftStore.subscribe,
    () => supportDraftStore.getSnapshot(scopeKey),
    () => EMPTY_SUPPORT_DRAFT,
  );

  const setText = useCallback(
    (nextText: string) => {
      supportDraftStore.syncSessionEpoch(useAuthStore.getState().sessionEpoch);
      supportDraftStore.setText(scopeKey, nextText);
    },
    [scopeKey],
  );

  const selectFiles = useCallback(
    (files: readonly File[]) => selectSupportFiles(scopeKey, activeScopeRef, files, policy, texts),
    [scopeKey, policy, texts],
  );

  const removeAttachment = useCallback(
    (id: string) => supportDraftStore.removeDraft(scopeKey, id),
    [scopeKey],
  );

  const clearAfterSend = useCallback((sentScope: string) => {
    supportDraftStore.clear(sentScope);
  }, []);

  return {
    text: snapshot.text,
    drafts: snapshot.drafts,
    attachError: snapshot.attachError,
    setText,
    selectFiles,
    removeAttachment,
    clearAfterSend,
  };
}
