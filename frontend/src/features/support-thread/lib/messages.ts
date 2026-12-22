import { SUPPORT_SIDE, type SupportMessage, type SupportSide } from '@/shared/support-api';

export function isOwnMessage(message: SupportMessage, side: SupportSide): boolean {
  return message.fromStaff === (side === SUPPORT_SIDE.STAFF);
}

export function mergeMessages(
  current: readonly SupportMessage[],
  incoming: readonly SupportMessage[],
): SupportMessage[] {
  const byId = new Map(current.map((message) => [message.id, message]));

  for (const message of incoming) {
    byId.set(message.id, message);
  }

  return [...byId.values()].toSorted((left, right) => left.id - right.id);
}

export function mergeFirstSupportPage(
  current: readonly SupportMessage[],
  currentNextCursor: string | null,
  isLoaded: boolean,
  incoming: readonly SupportMessage[],
  incomingNextCursor: string | null,
  baselineMaxId?: number,
): { items: SupportMessage[]; nextCursor: string | null } {
  if (!isLoaded) {
    return { items: mergeMessages(current, incoming), nextCursor: incomingNextCursor };
  }

  const effectiveBaseline =
    baselineMaxId ?? (current.length > 0 ? Math.max(...current.map((item) => item.id)) : 0);
  const incomingMin = incoming.length > 0 ? Math.min(...incoming.map((item) => item.id)) : 0;
  const incomingMax = incoming.length > 0 ? Math.max(...incoming.map((item) => item.id)) : 0;
  const hasGap =
    incomingNextCursor !== null &&
    effectiveBaseline > 0 &&
    incoming.length > 0 &&
    incomingMin > effectiveBaseline;

  if (!hasGap) {
    return { items: mergeMessages(current, incoming), nextCursor: currentNextCursor };
  }

  const liveNewer = current.filter((item) => item.id > incomingMax);
  return { items: mergeMessages(incoming, liveNewer), nextCursor: incomingNextCursor };
}

export function markOwnMessagesRead(
  messages: readonly SupportMessage[],
  side: SupportSide,
): SupportMessage[] {
  return messages.map((message) =>
    isOwnMessage(message, side) && !message.isRead ? { ...message, isRead: true } : message,
  );
}

export function lastIncomingMessageId(
  messages: readonly SupportMessage[],
  side: SupportSide,
): number | null {
  return messages.findLast((message) => !isOwnMessage(message, side))?.id ?? null;
}
