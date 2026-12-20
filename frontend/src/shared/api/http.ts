import { NO_RETRY_PATHS, REFRESH_PATH } from './endpoints/auth';
import {
  ApiError,
  type FieldError,
  getApiErrorCode,
  getApiErrorMessage,
  readJson,
  toApiError,
} from './http-error';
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
  REFRESH_LOCK_NAME,
  REQUEST_CREDENTIALS,
} from './request-config';

export { ApiError, getApiErrorCode, getApiErrorMessage, type FieldError };

export type HttpOptions = { signal?: AbortSignal; skipAuthRetry?: boolean };

export type RequestOptions = HttpOptions & { method: string; body?: unknown };

let sessionExpiredHandler: (() => void) | null = null;
let refreshInFlight: Promise<boolean> | null = null;

export function setSessionExpiredHandler(handler: (() => void) | null): void {
  sessionExpiredHandler = handler;
}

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

// The tabs of one browser share the session cookies, so they refresh one at a time: a tab that waited
// for the lock sends the refresh cookie the tab before it has just rotated, not the spent one.
// Without the Web Locks API (an old browser) every tab refreshes on its own, as before.
function withRefreshLock(refresh: () => Promise<boolean>): Promise<boolean> {
  return 'locks' in navigator ? navigator.locks.request(REFRESH_LOCK_NAME, refresh) : refresh();
}

async function performRefresh(): Promise<boolean> {
  try {
    return await withRefreshLock(async () => {
      const response = await send(REFRESH_PATH, { method: HTTP_METHOD.POST });

      return response.ok;
    });
  } catch {
    return false;
  } finally {
    refreshInFlight = null;
  }
}

// Concurrent callers of one tab share one refresh: the refresh token rotates, so a second parallel
// call would reuse a spent token.
function refreshSession(): Promise<boolean> {
  refreshInFlight ??= performRefresh();

  return refreshInFlight;
}

// Refreshes the session after the backend refused an expired one; when the refresh fails too, the
// session is over and the user is signed out. The socket of the courier uses it as well.
export async function refreshSessionOrExpire(): Promise<boolean> {
  const isRefreshed = await refreshSession();

  if (!isRefreshed) {
    sessionExpiredHandler?.();
  }

  return isRefreshed;
}

async function retryAfterRefresh(
  path: string,
  options: RequestOptions,
  failed: Response,
): Promise<Response> {
  const isRefreshed = await refreshSessionOrExpire();

  return isRefreshed ? send(path, options) : failed;
}

export async function sendOk(path: string, options: RequestOptions): Promise<Response> {
  let response = await send(path, options);

  if (
    response.status === HTTP_STATUS.UNAUTHORIZED &&
    options.skipAuthRetry !== true &&
    !NO_RETRY_PATHS.includes(path)
  ) {
    response = await retryAfterRefresh(path, options, response);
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
