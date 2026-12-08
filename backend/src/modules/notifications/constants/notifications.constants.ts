import { CronExpression } from '@nestjs/schedule';
import { LIST_LIMIT_MAX, LIST_LIMIT_MIN, SORT_DIRECTION } from '@/common/constants/list.constants';
import { NOTIFICATION_FIELD_LENGTH } from '@/common/constants/field-lengths.constants';

export const NOTIFICATION_ID_ROUTE_PARAM = ':notificationId';

export const NOTIFICATIONS_ROUTES = {
  BASE: 'notifications',
  UNREAD_COUNT: 'unread-count',
  MARK_READ: `${NOTIFICATION_ID_ROUTE_PARAM}/read`,
  MARK_SELECTED_READ: 'read-selected',
  MARK_ALL_READ: 'read-all',
} as const;

export const NOTIFICATIONS_PAGE_SIZE_DEFAULT = 20;
export const NOTIFICATIONS_PAGE_SIZE_MAX = LIST_LIMIT_MAX;
export const NOTIFICATIONS_BATCH_READ_MAX = 100;

export const NOTIFICATIONS_SORT_KEY = {
  CREATED_AT: 'createdAt',
} as const;

export const NOTIFICATIONS_DEFAULT_SORT_DIRECTION = SORT_DIRECTION.DESC;

export const NOTIFICATIONS_READ_STATUS = {
  UNREAD: 'unread',
  READ: 'read',
} as const;

export const NOTIFICATIONS_READ_STATUS_VALUES = [
  NOTIFICATIONS_READ_STATUS.UNREAD,
  NOTIFICATIONS_READ_STATUS.READ,
] as const;

export type NotificationsReadStatusFilter = (typeof NOTIFICATIONS_READ_STATUS_VALUES)[number];

export const NOTIFICATIONS_PERIOD = {
  TODAY: 'today',
  DAYS_7: '7d',
  DAYS_30: '30d',
} as const;

export const NOTIFICATIONS_PERIOD_VALUES = [
  NOTIFICATIONS_PERIOD.TODAY,
  NOTIFICATIONS_PERIOD.DAYS_7,
  NOTIFICATIONS_PERIOD.DAYS_30,
] as const;

export type NotificationsPeriodPreset = (typeof NOTIFICATIONS_PERIOD_VALUES)[number];

export const NOTIFICATIONS_PERIOD_DAY_OFFSETS: Record<NotificationsPeriodPreset, number> = {
  [NOTIFICATIONS_PERIOD.TODAY]: 0,
  [NOTIFICATIONS_PERIOD.DAYS_7]: 6,
  [NOTIFICATIONS_PERIOD.DAYS_30]: 29,
};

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
  STATUS_INVALID: 'Некорректный статус прочтения уведомлений',
  PERIOD_INVALID: 'Некорректный период фильтрации уведомлений',
  IDS_REQUIRED: 'Выберите хотя бы одно уведомление',
  IDS_TOO_MANY: `За один запрос можно выбрать не более ${NOTIFICATIONS_BATCH_READ_MAX} уведомлений`,
} as const;

export const NOTIFICATIONS_LOG_MESSAGES = {
  RETENTION_CLEANED: 'Deleted expired read notifications',
} as const;
