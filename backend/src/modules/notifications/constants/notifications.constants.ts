import { CronExpression } from '@nestjs/schedule';
import { LIST_LIMIT_MIN, SORT_DIRECTION } from '@/common/constants/list.constants';
import { NOTIFICATION_FIELD_LENGTH } from '@/common/constants/field-lengths.constants';

export const NOTIFICATION_ID_ROUTE_PARAM = ':notificationId';

export const NOTIFICATIONS_ROUTES = {
  BASE: 'notifications',
  UNREAD_COUNT: 'unread-count',
  MARK_READ: `${NOTIFICATION_ID_ROUTE_PARAM}/read`,
  MARK_ALL_READ: 'read-all',
} as const;

export const NOTIFICATIONS_PAGE_SIZE_DEFAULT = 20;
export const NOTIFICATIONS_PAGE_SIZE_MAX = 50;

export const NOTIFICATIONS_SORT_KEY = {
  CREATED_AT: 'createdAt',
} as const;

export const NOTIFICATIONS_DEFAULT_SORT_DIRECTION = SORT_DIRECTION.DESC;

export const NOTIFICATIONS_RETENTION_DAYS = 90;
export const NOTIFICATIONS_CLEANUP_BATCH_SIZE = 500;
export const NOTIFICATIONS_CLEANUP_CRON = CronExpression.EVERY_DAY_AT_3AM;

export const NOTIFICATIONS_MESSAGES = {
  NOTIFICATION_ID_INVALID: 'Некорректный идентификатор уведомления',
  LIMIT_INVALID: `Размер страницы: от ${LIST_LIMIT_MIN} до ${NOTIFICATIONS_PAGE_SIZE_MAX}`,
  NOT_FOUND: 'Уведомление не найдено',
  INVALID_TITLE: `Заголовок уведомления: от 1 до ${NOTIFICATION_FIELD_LENGTH.TITLE} символов`,
  INVALID_BODY: `Текст уведомления: от 1 до ${NOTIFICATION_FIELD_LENGTH.BODY} символов`,
  INVALID_EVENT_TYPE: 'Некорректный тип события уведомления',
  INVALID_EVENT_KEY: 'Некорректный ключ идемпотентности уведомления',
} as const;

export const NOTIFICATIONS_LOG_MESSAGES = {
  RETENTION_CLEANED: 'Deleted expired read notifications',
} as const;
