import { awaitSessionRotation } from './session-rotation';

export type ServerDisconnectTarget = {
  connect: () => void;
  reconnectWithFreshSession: () => Promise<void>;
  isStillActive: () => boolean;
  setReconnecting: () => void;
  clearRefreshed: () => void;
};

export async function runServerDisconnect(target: ServerDisconnectTarget): Promise<void> {
  const pendingRotation = awaitSessionRotation();

  if (pendingRotation !== null) {
    target.setReconnecting();
    const rotated = await pendingRotation;

    if (!target.isStillActive()) {
      return;
    }

    if (rotated) {
      target.clearRefreshed();
      target.connect();

      return;
    }
  }

  if (!target.isStillActive()) {
    return;
  }

  await target.reconnectWithFreshSession();
}
