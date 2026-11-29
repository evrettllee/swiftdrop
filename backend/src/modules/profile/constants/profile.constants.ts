import { MS_PER_MINUTE } from '@/common/constants/time.constants';

export const PROFILE_ROUTES = {
  BASE: 'profile',
  REAUTH_REQUEST: 'reauth/request',
  REAUTH_RESEND: 'reauth/resend',
  REAUTH_CONFIRM: 'reauth/confirm',
  EMAIL_CHANGE_REQUEST: 'email-change/request',
  EMAIL_CHANGE_RESEND: 'email-change/resend',
  EMAIL_CHANGE_CONFIRM: 'email-change/confirm',
  EMAIL_CHANGE_CANCEL: 'email-change/cancel',
  PASSWORD_CHANGE: 'password/change',
  PASSWORD_INITIAL: 'password/initial',
  SESSIONS_END_OTHERS: 'sessions/end-others',
} as const;

export const PROFILE_EDITABLE_FIELDS = ['firstName', 'lastName', 'phone'] as const;

export const PROFILE_USER_THROTTLE = {
  REAUTH_REQUEST: { limit: 5, ttlMs: 15 * MS_PER_MINUTE },
  REAUTH_RESEND: { limit: 5, ttlMs: 15 * MS_PER_MINUTE },
  REAUTH_CONFIRM: { limit: 15, ttlMs: 15 * MS_PER_MINUTE },
  EMAIL_CHANGE_REQUEST: { limit: 5, ttlMs: 15 * MS_PER_MINUTE },
  EMAIL_CHANGE_RESEND: { limit: 5, ttlMs: 15 * MS_PER_MINUTE },
  EMAIL_CHANGE_CONFIRM: { limit: 15, ttlMs: 15 * MS_PER_MINUTE },
  PASSWORD_CHANGE: { limit: 10, ttlMs: 15 * MS_PER_MINUTE },
  PASSWORD_INITIAL: { limit: 10, ttlMs: 15 * MS_PER_MINUTE },
  SESSIONS_END_OTHERS: { limit: 10, ttlMs: 15 * MS_PER_MINUTE },
} as const;

export const PROFILE_MESSAGES = {
  NOTHING_TO_UPDATE: 'Укажите хотя бы одно поле для обновления',
  PROFILE_BUSY: 'Профиль сейчас обновляется, попробуйте ещё раз',
  CURRENT_PASSWORD_REQUIRED: 'Введите текущий пароль',
  CURRENT_PASSWORD_INVALID: 'Неверный текущий пароль',
  REAUTH_REQUIRED: 'Требуется свежее подтверждение личности',
  EMAIL_UNCHANGED: 'Новый email совпадает с текущим',
  EMAIL_CHANGE_CODE_SENT: 'Код подтверждения отправлен на новый email',
  EMAIL_CHANGE_CANCELLED: 'Смена email отменена',
  NO_PENDING_EMAIL_CHANGE: 'Нет активного запроса на смену email',
  PASSWORD_NOT_SET: 'Для этого аккаунта ещё не задан пароль',
  PASSWORD_ALREADY_SET: 'Пароль уже установлен. Используйте смену пароля',
  PASSWORD_UNCHANGED: 'Новый пароль должен отличаться от текущего',
  PASSWORD_CHANGED: 'Пароль успешно изменён',
  OTHER_SESSIONS_ENDED: 'Все остальные сеансы завершены',
} as const;

export const PROFILE_LOG_MESSAGES = {
  USER_BUSY: 'Profile lock contention',
  PROFILE_UPDATED: 'Profile updated',
  EMAIL_CHANGE_REQUESTED: 'Email change OTP issued',
  EMAIL_CHANGE_CONFIRMED: 'Email change confirmed',
  EMAIL_CHANGE_REJECTED: 'Email change OTP rejected',
  EMAIL_CHANGE_CANCELLED: 'Email change cancelled',
  PASSWORD_CHANGED: 'User changed own password',
  INITIAL_PASSWORD_SET: 'OAuth user created initial password',
  OTHER_SESSIONS_ENDED: 'User ended other sessions',
} as const;
