const SESSION_ROTATION_GRACE_MS = 2000;

let pendingCount = 0;
let anySucceeded = false;
let rotationEpoch = 0;
let lastRotatedAtMs: number | null = null;
const settledWaiters: Array<(succeeded: boolean) => void> = [];

function resolveWaiters(succeeded: boolean): void {
  settledWaiters.splice(0).forEach((resolve) => resolve(succeeded));
}

export async function runWithSessionRotation<T>(work: () => Promise<T>): Promise<T> {
  if (pendingCount === 0) {
    anySucceeded = false;
  }

  const startEpoch = rotationEpoch;
  pendingCount += 1;

  try {
    const result = await work();

    if (rotationEpoch === startEpoch) {
      anySucceeded = true;
    }

    return result;
  } finally {
    if (rotationEpoch === startEpoch) {
      pendingCount = Math.max(0, pendingCount - 1);

      if (pendingCount === 0) {
        const succeeded = anySucceeded;
        anySucceeded = false;

        if (succeeded) {
          lastRotatedAtMs = Date.now();
        }

        resolveWaiters(succeeded);
      }
    }
  }
}

export function awaitSessionRotation(): Promise<boolean> | null {
  if (pendingCount > 0) {
    return new Promise((resolve) => {
      settledWaiters.push(resolve);
    });
  }

  if (lastRotatedAtMs !== null && Date.now() - lastRotatedAtMs <= SESSION_ROTATION_GRACE_MS) {
    lastRotatedAtMs = null;

    return Promise.resolve(true);
  }

  return null;
}

export function clearSessionRotationGrace(): void {
  lastRotatedAtMs = null;
}

export function markSessionReplacedGrace(): void {
  lastRotatedAtMs = Date.now();
}

export function invalidateSessionRotation(): void {
  rotationEpoch += 1;
  pendingCount = 0;
  anySucceeded = false;
  lastRotatedAtMs = null;
  resolveWaiters(false);
}
