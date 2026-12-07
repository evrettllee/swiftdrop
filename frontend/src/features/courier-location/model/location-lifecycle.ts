import { GEO_PROBLEM } from '../config/geolocation';
import {
  applyCapturedPoint,
  type CapturedPoint,
  clearShiftLifecycleState,
  createInitialLifecycleState,
  emitLifecycleSnapshot,
  isCapturedPointFresh,
  type LifecycleState,
  type LocationConfig,
  type LocationLifecycleDeps,
  type LocationSnapshot,
} from './location-state';

export type { LocationConfig, LocationLifecycleDeps, LocationSnapshot };

async function sendLatestPoint(
  state: LifecycleState,
  deps: LocationLifecycleDeps,
  forceAvailable = false,
): Promise<void> {
  const canSendShift = state.isAvailable || forceAvailable;

  if (state.isDisposed || !canSendShift || !state.isConnected || state.latest === null) {
    return;
  }

  if (!isCapturedPointFresh(state.latest, deps.now(), deps.freshMs)) {
    if (state.problem === null) {
      state.problem = GEO_PROBLEM.FAILED;
      emitLifecycleSnapshot(state, deps);
    }

    return;
  }

  state.hasAttemptedSend = true;
  await deps.sendPoint(state.latest.point);
}

async function performRecheck(state: LifecycleState, deps: LocationLifecycleDeps): Promise<void> {
  if (state.isDisposed || !state.isAvailable) {
    return;
  }

  const myEpoch = state.shiftEpoch;
  state.recheckToken += 1;
  const myToken = state.recheckToken;
  const watchAtStart = state.watchVersion;
  state.isChecking = true;
  emitLifecycleSnapshot(state, deps);

  const found = await deps.readPoint();

  if (
    state.isDisposed ||
    !state.isAvailable ||
    myEpoch !== state.shiftEpoch ||
    myToken !== state.recheckToken
  ) {
    return;
  }

  state.isChecking = false;

  if (typeof found === 'string') {
    if (state.watchVersion === watchAtStart) {
      state.problem = found;
    }

    emitLifecycleSnapshot(state, deps);

    return;
  }

  if (state.watchVersion === watchAtStart && applyCapturedPoint(state, deps, found)) {
    await sendLatestPoint(state, deps);

    return;
  }

  emitLifecycleSnapshot(state, deps);
}

function syncConfig(
  state: LifecycleState,
  deps: LocationLifecycleDeps,
  next: LocationConfig,
): void {
  if (state.isDisposed) {
    return;
  }

  const ownerChanged = state.ownerId !== next.ownerId;
  const wentOffShift = state.isAvailable && !next.isAvailable;

  state.ownerId = next.ownerId;
  state.isAvailable = next.isAvailable;
  state.isConnected = next.isConnected;

  if (ownerChanged || wentOffShift) {
    clearShiftLifecycleState(state, deps);

    return;
  }

  if (state.isAvailable && state.isConnected && !state.hasAttemptedSend && state.latest !== null) {
    void sendLatestPoint(state, deps);
  }
}

export function createLocationLifecycle(deps: LocationLifecycleDeps) {
  const state = createInitialLifecycleState();

  return {
    sync: (next: LocationConfig): void => syncConfig(state, deps, next),
    onWatchPosition: (captured: CapturedPoint): void => {
      if (state.isDisposed || !state.isAvailable) {
        return;
      }

      state.watchVersion += 1;

      if (applyCapturedPoint(state, deps, captured) && !state.hasAttemptedSend) {
        void sendLatestPoint(state, deps);
      }
    },
    onTick: (): Promise<void> => sendLatestPoint(state, deps),
    onDenied: (): void => {
      if (!state.isDisposed && state.isAvailable) {
        state.latest = null;
        state.problem = GEO_PROBLEM.DENIED;
        emitLifecycleSnapshot(state, deps);
      }
    },
    sendNow: async (captured: CapturedPoint): Promise<void> => {
      if (state.isDisposed || state.ownerId === null) {
        return;
      }

      if (applyCapturedPoint(state, deps, captured)) {
        await sendLatestPoint(state, deps, true);
      }
    },
    recheck: (): Promise<void> => performRecheck(state, deps),
    reset: (): void => {
      if (!state.isDisposed) {
        clearShiftLifecycleState(state, deps);
      }
    },
    dispose: (): void => {
      state.isDisposed = true;
      state.shiftEpoch += 1;
      state.recheckToken += 1;
    },
  };
}

export type LocationLifecycle = ReturnType<typeof createLocationLifecycle>;
