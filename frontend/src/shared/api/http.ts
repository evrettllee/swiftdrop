import { NO_RETRY_PATHS } from './endpoints/auth';
import {
  ApiError,
  type FieldError,
  getApiErrorCode,
  getApiErrorMessage,
  readJson,
  toApiError,
} from './http-error';
import { refreshSessionDetailed, setSessionExpiredHandler } from './http-refresh';
import {
  getHttpSessionGuard,
  isSessionGuardValid,
  REFRESH_RESULT,
  setHttpSessionGuard,
  withRefreshLock,
} from './refresh-lock';
import {
  API_BASE_PATH,
  API_ERROR_MESSAGES,
  CONTENT_TYPE_HEADER,
  CSRF_HEADER_NAME,
  CSRF_HEADER_VALUE,
  HTTP_METHOD,
  HTTP_STATUS,
  JSON_CONTENT_TYPE,
  NETWORK_ERROR_STATUS,
  REQUEST_CREDENTIALS,
} from './request-config';

export {
  ApiError,
  getApiErrorCode,
  getApiErrorMessage,
  setHttpSessionGuard,
  setSessionExpiredHandler,
  withRefreshLock,
  type FieldError,
};

export type HttpOptions = { signal?: AbortSignal; skipAuthRetry?: boolean };

export type RequestOptions = HttpOptions & { method: string; body?: unknown };

async function send(path: string, options: RequestOptions): Promise<Response> {
  const isFormData = options.body instanceof FormData;
  const headers: Record<string, string> = { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE };
  if (options.body !== undefined && !isFormData) {
    headers[CONTENT_TYPE_HEADER] = JSON_CONTENT_TYPE;
  }
  const body =
    options.body === undefined
      ? undefined
      : isFormData
        ? (options.body as FormData)
        : JSON.stringify(options.body);

  try {
    return await fetch(`${API_BASE_PATH}${path}`, {
      method: options.method,
      headers,
      body,
      credentials: REQUEST_CREDENTIALS,
      signal: options.signal,
    });
  } catch (error) {
    throw options.signal?.aborted === true
      ? error
      : new ApiError(NETWORK_ERROR_STATUS, API_ERROR_MESSAGES.NETWORK);
  }
}

function sendRefresh(path: string, method: string): Promise<Response> {
  return send(path, { method });
}

export async function refreshSessionOrExpire(expectedEpoch?: number): Promise<boolean> {
  const guard = getHttpSessionGuard();
  const epoch = expectedEpoch ?? guard.getEpoch();
  const result = await refreshSessionDetailed(sendRefresh, epoch, guard.getSyncSeq());
  return result === REFRESH_RESULT.REFRESHED;
}

function isRetryAllowed(options: RequestOptions, epoch: number, syncSeq: number): boolean {
  return options.signal?.aborted !== true && isSessionGuardValid(epoch, syncSeq);
}

async function retryAfterRefresh(
  path: string,
  options: RequestOptions,
  failed: Response,
  requestEpoch: number,
  requestSyncSeq: number,
): Promise<Response> {
  if (!isRetryAllowed(options, requestEpoch, requestSyncSeq)) {
    return failed;
  }
  const result = await refreshSessionDetailed(sendRefresh, requestEpoch, requestSyncSeq);
  if (
    result !== REFRESH_RESULT.REFRESHED ||
    !isRetryAllowed(options, requestEpoch, requestSyncSeq)
  ) {
    return failed;
  }
  return send(path, options);
}

export async function sendOk(path: string, options: RequestOptions): Promise<Response> {
  const guard = getHttpSessionGuard();
  const requestEpoch = guard.getEpoch();
  const requestSyncSeq = guard.getSyncSeq();
  let response = await send(path, options);

  if (
    response.status === HTTP_STATUS.UNAUTHORIZED &&
    options.skipAuthRetry !== true &&
    !NO_RETRY_PATHS.includes(path)
  ) {
    response = await retryAfterRefresh(path, options, response, requestEpoch, requestSyncSeq);
  }

  if (!response.ok) {
    throw await toApiError(response);
  }

  return response;
}

async function request(path: string, options: RequestOptions): Promise<unknown> {
  const response = await sendOk(path, options);

  return response.status === HTTP_STATUS.NO_CONTENT ? undefined : readJson(response);
}

export const http = {
  get: (path: string, options: HttpOptions = {}) =>
    request(path, { ...options, method: HTTP_METHOD.GET }),
  post: (path: string, body?: unknown, options: HttpOptions = {}) =>
    request(path, { ...options, method: HTTP_METHOD.POST, body }),
  put: (path: string, body?: unknown, options: HttpOptions = {}) =>
    request(path, { ...options, method: HTTP_METHOD.PUT, body }),
  patch: (path: string, body?: unknown, options: HttpOptions = {}) =>
    request(path, { ...options, method: HTTP_METHOD.PATCH, body }),
  delete: (path: string, options: HttpOptions = {}) =>
    request(path, { ...options, method: HTTP_METHOD.DELETE }),
};
