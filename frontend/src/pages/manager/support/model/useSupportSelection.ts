import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { type CollectionListParams, LIST_HISTORY_MODE } from '@/shared/lib/list-params';
import { type SupportTicket, SUPPORT_VIEW } from '@/shared/support-api';
import type { SupportParams } from '../config/params';
import { shouldClearSelectedTicket, supportFilterSignature } from './ticket-selection';
import type { useSupportQueue } from './useSupportQueue';

type QueueResult = ReturnType<typeof useSupportQueue>;
type PinnedDirect = { ticketId: number; filterSig: string } | null;

function resolvePinnedDirectLink(
  pinRef: RefObject<PinnedDirect>,
  prevTicketRef: RefObject<number | null>,
  fromQueueRef: RefObject<boolean>,
  ticket: number | null,
  filterSig: string,
): boolean {
  if (prevTicketRef.current !== ticket) {
    prevTicketRef.current = ticket;
    if (fromQueueRef.current) {
      fromQueueRef.current = false;
      pinRef.current = null;
    } else {
      pinRef.current = ticket === null ? null : { ticketId: ticket, filterSig };
    }
  } else if (pinRef.current !== null && pinRef.current.filterSig !== filterSig) {
    pinRef.current = null;
  }

  return (
    pinRef.current !== null &&
    pinRef.current.ticketId === ticket &&
    pinRef.current.filterSig === filterSig
  );
}

function useSelectionReconcileEffect(
  values: SupportParams,
  queue: QueueResult,
  syncedTicket: SupportTicket | null,
  pinRef: RefObject<PinnedDirect>,
  prevTicketRef: RefObject<number | null>,
  fromQueueRef: RefObject<boolean>,
  clearSelection: () => void,
) {
  const filterSig = supportFilterSignature(values);

  useEffect(() => {
    const isPinnedDirectLink = resolvePinnedDirectLink(
      pinRef,
      prevTicketRef,
      fromQueueRef,
      values.ticket,
      filterSig,
    );
    const activeTicket = syncedTicket?.id === values.ticket ? syncedTicket : null;

    if (
      shouldClearSelectedTicket({
        selectedId: values.ticket,
        values,
        listData: queue.list.data,
        listLoading: queue.list.isLoading,
        listError: queue.list.message,
        selectedTicket: activeTicket,
        isPinnedDirectLink,
      })
    ) {
      clearSelection();
    }
  }, [
    values,
    filterSig,
    syncedTicket,
    queue.list.data,
    queue.list.isLoading,
    queue.list.message,
    pinRef,
    prevTicketRef,
    fromQueueRef,
    clearSelection,
  ]);
}

export function useSupportSelection(
  params: CollectionListParams<SupportParams>,
  queue: QueueResult,
) {
  const { values, update } = params;
  const [syncedTicket, setSyncedTicket] = useState<SupportTicket | null>(null);
  const pinnedDirectRef = useRef<PinnedDirect>(null);
  const prevUrlTicketRef = useRef<number | null>(null);
  const nextClickFromQueueRef = useRef(false);

  const selectTicket = useCallback(
    (ticketId: number) => {
      nextClickFromQueueRef.current = true;
      pinnedDirectRef.current = null;
      update({ ticket: ticketId, page: values.page });
    },
    [update, values.page],
  );

  const clearSelection = useCallback(() => {
    pinnedDirectRef.current = null;
    update({ ticket: null, page: values.page }, LIST_HISTORY_MODE.REPLACE);
  }, [update, values.page]);

  const navigateBackToQueue = useCallback(() => {
    pinnedDirectRef.current = null;
    update({ ticket: null, page: values.page });
  }, [update, values.page]);

  const handleTicketClosed = useCallback(
    (closedTicketId: number) => {
      queue.reload();
      if (values.ticket === closedTicketId && values.view !== SUPPORT_VIEW.CLOSED) {
        clearSelection();
      }
    },
    [queue, values.ticket, values.view, clearSelection],
  );

  useSelectionReconcileEffect(
    values,
    queue,
    syncedTicket,
    pinnedDirectRef,
    prevUrlTicketRef,
    nextClickFromQueueRef,
    clearSelection,
  );

  return { selectTicket, navigateBackToQueue, handleTicketClosed, setSyncedTicket };
}
