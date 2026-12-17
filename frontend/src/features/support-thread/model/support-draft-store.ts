import { useAuthStore } from '@/shared/session';
import type { SupportSide } from '@/shared/support-api';
import {
  type AttachmentDraft,
  revokeAttachmentDraft,
  revokeAttachmentDrafts,
} from '@/shared/ui/chat';

export const MAX_SUPPORT_DRAFT_SCOPES = 20;

export type SupportDraftEntry = {
  readonly text: string;
  readonly drafts: readonly AttachmentDraft[];
  readonly attachError: string | null;
};

export const EMPTY_SUPPORT_DRAFT: SupportDraftEntry = {
  text: '',
  drafts: [],
  attachError: null,
};

type RevokeMany = (drafts: readonly AttachmentDraft[]) => void;
type RevokeOne = (draft: AttachmentDraft | null) => void;

export function supportDraftScopeKey(side: SupportSide, ticketId: number): string {
  return `${side}:${ticketId}`;
}

function isEntryEmpty(entry: SupportDraftEntry): boolean {
  return entry.text === '' && entry.drafts.length === 0 && entry.attachError === null;
}

function upsertEntry(
  entries: Map<string, SupportDraftEntry>,
  scopeKey: string,
  next: SupportDraftEntry,
  revokeAll: RevokeMany,
): void {
  entries.delete(scopeKey);
  if (isEntryEmpty(next)) return;
  entries.set(scopeKey, next);
  while (entries.size > MAX_SUPPORT_DRAFT_SCOPES) {
    const oldestKey = entries.keys().next().value;
    if (oldestKey === undefined) break;
    const oldest = entries.get(oldestKey);
    if (oldest !== undefined) revokeAll(oldest.drafts);
    entries.delete(oldestKey);
  }
}

function removeScopeDraft(
  entries: Map<string, SupportDraftEntry>,
  scopeKey: string,
  id: string,
  revokeOne: RevokeOne,
  revokeAll: RevokeMany,
): boolean {
  const current = entries.get(scopeKey);
  if (current === undefined) return false;
  revokeOne(current.drafts.find((item) => item.id === id) ?? null);
  upsertEntry(
    entries,
    scopeKey,
    { ...current, drafts: current.drafts.filter((item) => item.id !== id), attachError: null },
    revokeAll,
  );
  return true;
}

function clearScopeEntry(
  entries: Map<string, SupportDraftEntry>,
  scopeKey: string,
  revokeAll: RevokeMany,
): boolean {
  const existing = entries.get(scopeKey);
  if (existing === undefined) return false;
  revokeAll(existing.drafts);
  entries.delete(scopeKey);
  return true;
}

function clearAllEntries(entries: Map<string, SupportDraftEntry>, revokeAll: RevokeMany): boolean {
  if (entries.size === 0) return false;
  entries.forEach((entry) => revokeAll(entry.drafts));
  entries.clear();
  return true;
}

export function createSupportDraftStore(
  revokeAll: RevokeMany = revokeAttachmentDrafts,
  revokeOne: RevokeOne = revokeAttachmentDraft,
) {
  const entries = new Map<string, SupportDraftEntry>();
  const listeners = new Set<() => void>();
  let sessionEpoch = 0;
  const emit = () => listeners.forEach((listener) => listener());
  const write = (key: string, next: SupportDraftEntry) => {
    upsertEntry(entries, key, next, revokeAll);
    emit();
  };
  const clearAll = () => {
    if (clearAllEntries(entries, revokeAll)) emit();
  };

  return {
    syncSessionEpoch: (nextEpoch: number) => {
      if (nextEpoch === sessionEpoch) return;
      sessionEpoch = nextEpoch;
      clearAll();
    },
    getSessionEpoch: () => sessionEpoch,
    getSnapshot: (key: string) => entries.get(key) ?? EMPTY_SUPPORT_DRAFT,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setText: (key: string, text: string) =>
      write(key, { ...(entries.get(key) ?? EMPTY_SUPPORT_DRAFT), text, attachError: null }),
    setAttachError: (key: string, attachError: string | null) =>
      write(key, { ...(entries.get(key) ?? EMPTY_SUPPORT_DRAFT), attachError }),
    appendDrafts: (key: string, incoming: readonly AttachmentDraft[]) => {
      const current = entries.get(key) ?? EMPTY_SUPPORT_DRAFT;
      write(key, { ...current, drafts: [...current.drafts, ...incoming], attachError: null });
    },
    removeDraft: (key: string, id: string) => {
      if (removeScopeDraft(entries, key, id, revokeOne, revokeAll)) emit();
    },
    clear: (key: string) => {
      if (clearScopeEntry(entries, key, revokeAll)) emit();
    },
    clearAll,
    scopeCount: () => entries.size,
  };
}

export const supportDraftStore = createSupportDraftStore();

useAuthStore.subscribe((state) => {
  supportDraftStore.syncSessionEpoch(state.sessionEpoch);
});

export function clearSupportDraft(side: SupportSide, ticketId: number): void {
  supportDraftStore.clear(supportDraftScopeKey(side, ticketId));
}
