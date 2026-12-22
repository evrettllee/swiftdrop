import { API_BASE_PATH, AUTH_API_PATHS } from '@/shared/api';

// OAuth: a full-page navigation, not an API call, so the base path is included.
export const OAUTH_START_URLS = {
  google: `${API_BASE_PATH}${AUTH_API_PATHS.GOOGLE}`,
  yandex: `${API_BASE_PATH}${AUTH_API_PATHS.YANDEX}`,
} as const;
