import { useCallback, useEffect, useRef } from 'react';
import { getSupportMessages, type SupportMessage, type SupportSide } from '@/shared/support-api';
import { mergeFirstSupportPage, mergeMessages } from '../lib/messages';

export type SupportThreadData = {
  ticketId: number;
  items: SupportMessage[];
  nextCursor: string | null;
  isLoaded: boolean;
  isLoadingOlder: boolean;
};

export type ThreadUpdate = (change: (thread: SupportThreadData) => SupportThreadData) => void;

export function useFirstSupportPage(
  side: SupportSide,
  ticketId: number,
  rejoins: number,
  getBaselineMaxId: () => number,
  update: ThreadUpdate,
): void {
  useEffect(() => {
    const controller = new AbortController();
    const baselineMaxId = getBaselineMaxId();

    getSupportMessages(side, ticketId, null, { signal: controller.signal }).then(
      (page) => {
        if (controller.signal.aborted) return;
        update((value) => ({
          ...value,
          ...mergeFirstSupportPage(
            value.items,
            value.nextCursor,
            value.isLoaded,
            page.items,
            page.nextCursor,
            baselineMaxId,
          ),
          isLoaded: true,
        }));
      },
      () => {
        if (!controller.signal.aborted) update((value) => ({ ...value, isLoaded: true }));
      },
    );

    return () => controller.abort();
  }, [side, ticketId, rejoins, getBaselineMaxId, update]);
}

export function useLoadOlderSupportMessages(
  side: SupportSide,
  ticketId: number,
  nextCursor: string | null,
  isLoadingOlder: boolean,
  update: ThreadUpdate,
): () => Promise<void> {
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, [side, ticketId]);

  return useCallback(async () => {
    if (nextCursor === null || isLoadingOlder) return;

    const controller = new AbortController();
    abortRef.current?.abort();
    abortRef.current = controller;
    update((value) => ({ ...value, isLoadingOlder: true }));

    try {
      const page = await getSupportMessages(side, ticketId, nextCursor, {
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        update((value) => ({
          ...value,
          items: mergeMessages(value.items, page.items),
          nextCursor: page.nextCursor,
          isLoadingOlder: false,
        }));
      }
    } catch {
      if (!controller.signal.aborted) update((value) => ({ ...value, isLoadingOlder: false }));
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  }, [side, ticketId, nextCursor, isLoadingOlder, update]);
}
