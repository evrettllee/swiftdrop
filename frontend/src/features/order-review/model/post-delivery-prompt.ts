import { z } from 'zod';
import { create } from 'zustand';
import { http, orderListItemSchema, ORDERS_API_PATHS } from '@/shared/api';
import { useAuthStore } from '@/shared/session';
import type { OrderPagePromptContext } from './prompt-visibility';

const STORAGE_PREFIX = 'swiftdrop:dismissed-review-prompts:v1:';
const MAX_DISMISSED_IDS = 100;
const PROBE_QUERY = 'status=finished&unrated=true&limit=1';

const dismissedIdsSchema = z.array(z.number().int().positive());
const probeResponseSchema = z.object({ items: z.array(orderListItemSchema) });

type PostDeliveryPromptState = {
  userId: number | null;
  orderId: number | null;
  latestOrderId: number | null;
  revision: number;
  checkedSessionKey: string | null;
  visibleReviewSurfaceCount: number;
  orderPageContext: OrderPagePromptContext | null;
};

const INITIAL_STATE: PostDeliveryPromptState = {
  userId: null,
  orderId: null,
  latestOrderId: null,
  revision: 0,
  checkedSessionKey: null,
  visibleReviewSurfaceCount: 0,
  orderPageContext: null,
};

export const usePostDeliveryPromptStore = create<PostDeliveryPromptState>()(() => INITIAL_STATE);
const memoryDismissedByUser = new Map<number, Set<number>>();

function storageKey(userId: number): string {
  return `${STORAGE_PREFIX}${userId}`;
}

function readDismissedIds(userId: number): number[] {
  const inMemory = [...(memoryDismissedByUser.get(userId) ?? [])];
  if (typeof window === 'undefined') return inMemory;
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (raw === null) return inMemory;
    const parsed = dismissedIdsSchema.safeParse(JSON.parse(raw));
    return parsed.success ? [...new Set([...parsed.data, ...inMemory])] : inMemory;
  } catch {
    return inMemory;
  }
}

function writeDismissedId(userId: number, orderId: number): void {
  const existing = memoryDismissedByUser.get(userId) ?? new Set<number>();
  existing.add(orderId);
  memoryDismissedByUser.set(userId, existing);
  if (typeof window === 'undefined') return;
  try {
    const next = [orderId, ...readDismissedIds(userId).filter((id) => id !== orderId)].slice(
      0,
      MAX_DISMISSED_IDS,
    );
    window.localStorage.setItem(storageKey(userId), JSON.stringify(next));
  } catch {
    return;
  }
}

export function isPromptDismissed(userId: number, orderId: number): boolean {
  return readDismissedIds(userId).includes(orderId);
}

export function resetPostDeliveryPromptState(): void {
  memoryDismissedByUser.clear();
  usePostDeliveryPromptStore.setState(INITIAL_STATE);
}

export function enqueuePostDeliveryPrompt(userId: number, orderId: number): void {
  const isDismissed = isPromptDismissed(userId, orderId);
  usePostDeliveryPromptStore.setState((prev) => {
    const sameUser = prev.userId === userId;
    if (isDismissed) {
      return sameUser && prev.orderId !== null
        ? prev
        : { ...prev, userId, orderId: null, latestOrderId: orderId };
    }
    const isNewOrder = !sameUser || prev.orderId !== orderId;
    return {
      ...prev,
      userId,
      orderId,
      latestOrderId: orderId,
      revision: isNewOrder ? prev.revision + 1 : prev.revision,
    };
  });
}

export function dismissPostDeliveryPrompt(userId: number, orderId: number): void {
  writeDismissedId(userId, orderId);
  usePostDeliveryPromptStore.setState((prev) =>
    prev.userId === userId && (prev.orderId === orderId || prev.latestOrderId === orderId)
      ? { ...prev, orderId: null, latestOrderId: orderId }
      : prev,
  );
}

export function clearStalePostDeliveryPrompt(userId: number, orderId: number): void {
  usePostDeliveryPromptStore.setState((prev) =>
    prev.userId === userId && (prev.orderId === orderId || prev.latestOrderId === orderId)
      ? { ...prev, orderId: null, latestOrderId: null }
      : prev,
  );
}

export function registerVisibleReviewSurface(): () => void {
  usePostDeliveryPromptStore.setState((prev) => ({
    ...prev,
    visibleReviewSurfaceCount: prev.visibleReviewSurfaceCount + 1,
  }));
  return () => {
    usePostDeliveryPromptStore.setState((prev) => ({
      ...prev,
      visibleReviewSurfaceCount: Math.max(0, prev.visibleReviewSurfaceCount - 1),
    }));
  };
}

export function setOrderPagePromptContext(orderPageContext: OrderPagePromptContext | null): void {
  usePostDeliveryPromptStore.setState((prev) => ({ ...prev, orderPageContext }));
}

export async function probeLatestUnratedOrder(userId: number, sessionEpoch: number): Promise<void> {
  const sessionKey = `${sessionEpoch}:${userId}`;
  if (usePostDeliveryPromptStore.getState().checkedSessionKey === sessionKey) return;
  usePostDeliveryPromptStore.setState((prev) => ({ ...prev, checkedSessionKey: sessionKey }));
  try {
    const data = probeResponseSchema.parse(
      await http.get(`${ORDERS_API_PATHS.ORDERS}?${PROBE_QUERY}`, { skipAuthRetry: true }),
    );
    if (useAuthStore.getState().sessionEpoch !== sessionEpoch) return;
    const candidate = data.items[0];
    if (candidate !== undefined && !candidate.hasReview) {
      enqueuePostDeliveryPrompt(userId, candidate.orderId);
    }
  } catch {
    return;
  }
}
