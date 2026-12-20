import { MS_PER_MINUTE } from '@/common/constants/time.constants';
import {
  MEDIA_ALLOWED_IMAGE_MIME_TYPES,
  MEDIA_IMAGE_MAX_BYTES,
  MEDIA_IMAGE_MAX_HEIGHT,
  MEDIA_IMAGE_MAX_PIXELS,
  MEDIA_IMAGE_MAX_WIDTH,
  MEDIA_IMAGE_MIN_DIMENSION,
  MEDIA_IMAGE_OUTPUT_QUALITY,
  MEDIA_IMAGE_PNG_COMPRESSION_LEVEL,
} from '@/integrations/media/constants/media.constants';
import type { ImageProcessingPolicy } from '@/integrations/media/types/media.types';
import { STORAGE_MIME_TYPE } from '@/integrations/storage/constants/storage.constants';

export const PROFILE_ROUTES = {
  BASE: 'profile',
  AVATAR: 'avatar',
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
  SIGN_IN_METHODS_OAUTH_START: 'sign-in-methods/oauth/:provider/start',
  SIGN_IN_METHODS_OAUTH_UNLINK: 'sign-in-methods/oauth/:provider',
} as const;

export const PROFILE_EDITABLE_FIELDS = ['firstName', 'lastName', 'phone'] as const;

export const PROFILE_AVATAR_FILE_FIELD = 'file';
export const PROFILE_AVATAR_STORAGE_PREFIX = 'avatars';
export const PROFILE_AVATAR_MAX_FILES = 1;
export const PROFILE_AVATAR_MAX_FIELDS = 0;
export const PROFILE_AVATAR_MAX_PARTS = 1;
export const PROFILE_AVATAR_SIZE_PX = 512;
export const PROFILE_AVATAR_MAX_OUTPUT_BYTES = 1024 * 1024;
export const PROFILE_AVATAR_UPLOAD_THROTTLE_LIMIT = 10;
export const PROFILE_AVATAR_REMOVE_THROTTLE_LIMIT = 10;

export const PROFILE_AVATAR_CLEANUP_REASONS = {
  ROLLBACK: 'avatar_persist_failed',
  REPLACED: 'avatar_replaced',
  REMOVED: 'avatar_removed',
} as const;

export const PROFILE_AVATAR_IMAGE_POLICY: ImageProcessingPolicy = {
  maxInputBytes: MEDIA_IMAGE_MAX_BYTES,
  allowedMimeTypes: MEDIA_ALLOWED_IMAGE_MIME_TYPES,
  minDimension: MEDIA_IMAGE_MIN_DIMENSION,
  maxWidth: MEDIA_IMAGE_MAX_WIDTH,
  maxHeight: MEDIA_IMAGE_MAX_HEIGHT,
  maxPixels: MEDIA_IMAGE_MAX_PIXELS,
  quality: MEDIA_IMAGE_OUTPUT_QUALITY,
  pngCompressionLevel: MEDIA_IMAGE_PNG_COMPRESSION_LEVEL,
  resize: {
    width: PROFILE_AVATAR_SIZE_PX,
    height: PROFILE_AVATAR_SIZE_PX,
    fit: 'cover',
    position: 'centre',
    outputMimeType: STORAGE_MIME_TYPE.WEBP,
    maxOutputBytes: PROFILE_AVATAR_MAX_OUTPUT_BYTES,
    quality: MEDIA_IMAGE_OUTPUT_QUALITY,
  },
};

export const PROFILE_USER_THROTTLE = {
  AVATAR_UPLOAD: { limit: PROFILE_AVATAR_UPLOAD_THROTTLE_LIMIT, ttlMs: MS_PER_MINUTE },
  AVATAR_REMOVE: { limit: PROFILE_AVATAR_REMOVE_THROTTLE_LIMIT, ttlMs: MS_PER_MINUTE },
  REAUTH_REQUEST: { limit: 5, ttlMs: 15 * MS_PER_MINUTE },
  REAUTH_RESEND: { limit: 5, ttlMs: 15 * MS_PER_MINUTE },
  REAUTH_CONFIRM: { limit: 15, ttlMs: 15 * MS_PER_MINUTE },
  EMAIL_CHANGE_REQUEST: { limit: 5, ttlMs: 15 * MS_PER_MINUTE },
  EMAIL_CHANGE_RESEND: { limit: 5, ttlMs: 15 * MS_PER_MINUTE },
  EMAIL_CHANGE_CONFIRM: { limit: 15, ttlMs: 15 * MS_PER_MINUTE },
  PASSWORD_CHANGE: { limit: 10, ttlMs: 15 * MS_PER_MINUTE },
  PASSWORD_INITIAL: { limit: 10, ttlMs: 15 * MS_PER_MINUTE },
  SESSIONS_END_OTHERS: { limit: 10, ttlMs: 15 * MS_PER_MINUTE },
  OAUTH_LINK_START: { limit: 10, ttlMs: 15 * MS_PER_MINUTE },
  OAUTH_UNLINK: { limit: 10, ttlMs: 15 * MS_PER_MINUTE },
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
  AVATAR_REQUIRED: 'Прикрепите фотографию профиля',
  AVATAR_NOT_FOUND: 'Аватар пользователя не найден',
  AVATAR_STORAGE_UNAVAILABLE: 'Сервис хранения файлов временно недоступен',
  AVATAR_COMMIT_UNCERTAIN: 'Не удалось подтвердить сохранение аватара, обновите профиль',
} as const;

export const PROFILE_LOG_MESSAGES = {
  USER_BUSY: 'Profile lock contention',
  PROFILE_UPDATED: 'Profile updated',
  AVATAR_UPDATED: 'Profile avatar updated',
  AVATAR_REMOVED: 'Profile avatar removed',
  AVATAR_COMMIT_UNCERTAIN: 'Profile avatar transaction commit uncertain; retaining object',
  EMAIL_CHANGE_REQUESTED: 'Email change OTP issued',
  EMAIL_CHANGE_CONFIRMED: 'Email change confirmed',
  EMAIL_CHANGE_REJECTED: 'Email change OTP rejected',
  EMAIL_CHANGE_CANCELLED: 'Email change cancelled',
  PASSWORD_CHANGED: 'User changed own password',
  INITIAL_PASSWORD_SET: 'OAuth user created initial password',
  OTHER_SESSIONS_ENDED: 'User ended other sessions',
} as const;
