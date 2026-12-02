import { API_ERROR_MESSAGES } from '@/shared/api';

export const LOGOUT_CONFIRM_TEXTS = {
  TITLE: 'Выйти из аккаунта?',
  CANCEL: 'Отмена',
  CONFIRM: 'Выйти',
  CONFIRMING: 'Выходим',
  ERROR_FALLBACK: API_ERROR_MESSAGES.GENERIC,
} as const;
