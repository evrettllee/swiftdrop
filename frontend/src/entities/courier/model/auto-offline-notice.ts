import type { CourierMe } from '@/shared/api';

const AUTO_OFFLINE_ACK_KEY_PREFIX = 'swiftdrop:courier-auto-offline-ack:v1:';
const memoryAcknowledgements = new Map<number, string>();

export type AutoOfflineStorage = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
};

function resolveStorage(storage?: AutoOfflineStorage): AutoOfflineStorage | null {
  if (storage !== undefined) {
    return storage;
  }

  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function readAcknowledgedAutoOfflineAt(
  userId: number,
  storage?: AutoOfflineStorage,
): string | null {
  const target = resolveStorage(storage);

  if (target !== null) {
    try {
      const saved = target.getItem(`${AUTO_OFFLINE_ACK_KEY_PREFIX}${userId}`);

      if (saved !== null) {
        return saved;
      }
    } catch {
      return memoryAcknowledgements.get(userId) ?? null;
    }
  }

  return memoryAcknowledgements.get(userId) ?? null;
}

export function markAutoOfflineNoticeShown(
  userId: number,
  autoOfflineAt: string,
  storage?: AutoOfflineStorage,
): void {
  memoryAcknowledgements.set(userId, autoOfflineAt);
  const target = resolveStorage(storage);

  if (target === null) {
    return;
  }

  try {
    target.setItem(`${AUTO_OFFLINE_ACK_KEY_PREFIX}${userId}`, autoOfflineAt);
  } catch {
    return;
  }
}

export function resetAutoOfflineNoticeMemory(): void {
  memoryAcknowledgements.clear();
}

export function getUnshownAutoOfflineAt(
  userId: number | null,
  profile: CourierMe | null,
  storage?: AutoOfflineStorage,
): string | null {
  if (
    userId === null ||
    profile === null ||
    profile.isAvailable ||
    profile.activeOrderId !== null ||
    profile.autoOfflineAt === null ||
    profile.autoOfflineAt === undefined
  ) {
    return null;
  }

  const acknowledged = readAcknowledgedAutoOfflineAt(userId, storage);

  return acknowledged === profile.autoOfflineAt ? null : profile.autoOfflineAt;
}
