import type { OrderListItem } from '@/shared/api';

export type OrdersReminderState =
  { kind: 'none' } | { kind: 'single'; orderId: number } | { kind: 'aggregate'; count: number };

type ResolveOrdersReminderInput = {
  unratedCount: number;
  isUnratedFilterActive: boolean;
  userId: number | null;
  promptUserId: number | null;
  promptOrderId: number | null;
  latestOrderId: number | null;
  isOrderDismissed: (userId: number, orderId: number) => boolean;
  isAggregateDismissed: boolean;
  visibleItems: readonly OrderListItem[];
};

export function findStaleReviewedPromptOrderId(
  userId: number | null,
  promptUserId: number | null,
  promptOrderId: number | null,
  visibleItems: readonly OrderListItem[],
): number | null {
  if (userId === null || promptUserId !== userId || promptOrderId === null) {
    return null;
  }

  return visibleItems.some((item) => item.orderId === promptOrderId && item.hasReview)
    ? promptOrderId
    : null;
}

export function resolveOrdersReminder({
  unratedCount,
  isUnratedFilterActive,
  userId,
  promptUserId,
  promptOrderId,
  latestOrderId,
  isOrderDismissed,
  isAggregateDismissed,
  visibleItems,
}: ResolveOrdersReminderInput): OrdersReminderState {
  if (isUnratedFilterActive || unratedCount <= 0) {
    return { kind: 'none' };
  }

  if (unratedCount === 1) {
    const isSameOwner = userId !== null && promptUserId === userId;
    const isKnownReviewed =
      isSameOwner &&
      promptOrderId !== null &&
      visibleItems.some((item) => item.orderId === promptOrderId && item.hasReview);

    if (
      isSameOwner &&
      promptOrderId !== null &&
      !isKnownReviewed &&
      !isOrderDismissed(userId, promptOrderId)
    ) {
      return { kind: 'single', orderId: promptOrderId };
    }

    if (isSameOwner && latestOrderId !== null && isOrderDismissed(userId, latestOrderId)) {
      return { kind: 'none' };
    }

    return isAggregateDismissed ? { kind: 'none' } : { kind: 'aggregate', count: 1 };
  }

  return isAggregateDismissed ? { kind: 'none' } : { kind: 'aggregate', count: unratedCount };
}
