import { REFRESH_PATH } from './endpoints/auth';
import {
  getHttpSessionGuard,
  isSessionGuardValid,
  REFRESH_RESULT,
  type RefreshResult,
  withRefreshLock,
} from './refresh-lock';
import { HTTP_METHOD, HTTP_STATUS } from './request-config';

type RefreshSender = (path: string, method: string) => Promise<Response>;
type InFlightRefresh = {
  id: number;
  epoch: number;
  syncSeq: number;
  promise: Promise<RefreshResult>;
};

let sessionExpiredHandler: ((expectedEpoch?: number) => void) | null = null;
let refreshInFlight: InFlightRefresh | null = null;
let nextRefreshId = 0;

export function setSessionExpiredHandler(handler: ((expectedEpoch?: number) => void) | null): void {
  sessionExpiredHandler = handler;
}

async function classifyRefreshResponse(
  sendRefresh: RefreshSender,
  expectedEpoch: number,
  expectedSyncSeq: number,
): Promise<RefreshResult> {
  if (!isSessionGuardValid(expectedEpoch, expectedSyncSeq)) {
    return REFRESH_RESULT.STALE;
  }
  const response = await sendRefresh(REFRESH_PATH, HTTP_METHOD.POST);
  if (response.ok) {
    return REFRESH_RESULT.REFRESHED;
  }
  return response.status === HTTP_STATUS.UNAUTHORIZED || response.status === HTTP_STATUS.FORBIDDEN
    ? REFRESH_RESULT.UNAUTHORIZED
    : REFRESH_RESULT.NETWORK_ERROR;
}

function startRefresh(
  sendRefresh: RefreshSender,
  expectedEpoch: number,
  expectedSyncSeq: number,
): Promise<RefreshResult> {
  if (
    refreshInFlight !== null &&
    refreshInFlight.epoch === expectedEpoch &&
    refreshInFlight.syncSeq === expectedSyncSeq
  ) {
    return refreshInFlight.promise;
  }

  const id = ++nextRefreshId;
  const promise: Promise<RefreshResult> = (async () => {
    if (!isSessionGuardValid(expectedEpoch, expectedSyncSeq)) {
      return REFRESH_RESULT.STALE;
    }
    try {
      return await withRefreshLock(() =>
        classifyRefreshResponse(sendRefresh, expectedEpoch, expectedSyncSeq),
      );
    } catch {
      return REFRESH_RESULT.NETWORK_ERROR;
    } finally {
      if (refreshInFlight?.id === id) {
        refreshInFlight = null;
      }
    }
  })();

  refreshInFlight = { id, epoch: expectedEpoch, syncSeq: expectedSyncSeq, promise };
  return promise;
}

export async function refreshSessionDetailed(
  sendRefresh: RefreshSender,
  expectedEpoch: number,
  expectedSyncSeq: number,
): Promise<RefreshResult> {
  const result = await startRefresh(sendRefresh, expectedEpoch, expectedSyncSeq);
  if (
    result === REFRESH_RESULT.UNAUTHORIZED &&
    getHttpSessionGuard().getEpoch() === expectedEpoch
  ) {
    sessionExpiredHandler?.(expectedEpoch);
  }
  return result;
}
