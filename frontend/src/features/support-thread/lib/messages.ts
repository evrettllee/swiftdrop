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
): { items: SupportMessage[]; nextCursor: string | null } {
  if (!isLoaded) {
    return { items: mergeMessages(current, incoming), nextCursor: incomingNextCursor };
  }

  const hasGap =
    incomingNextCursor !== null &&
    current.length > 0 &&
    incoming.length > 0 &&
    Math.min(...incoming.map((item) => item.id)) > Math.max(...current.map((item) => item.id));

  return hasGap
    ? { items: [...incoming].toSorted((a, b) => a.id - b.id), nextCursor: incomingNextCursor }
    : { items: mergeMessages(current, incoming), nextCursor: currentNextCursor };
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
