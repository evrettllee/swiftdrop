import {
  NOTIFICATION_CATEGORY,
  type NotificationCategory,
  NOTIFICATION_PERIOD_FILTER,
  type NotificationPeriodFilter,
  NOTIFICATION_READ_STATUS_FILTER,
  type NotificationReadStatusFilter,
  NOTIFICATION_SORT_OPTION,
  type NotificationSortOption,
  UI_TEXTS,
} from '@/shared/config';
import { formatCount, pluralize, type PluralForms } from '@/shared/lib/format';
import { ROLE, type Role } from '@/shared/session';

export const NOTIFICATION_PREVIEW_LIMIT = 5;
export const NOTIFICATION_PAGE_LIMIT = 20;
export const NOTIFICATION_BATCH_READ_MAX = 100;
export const NOTIFICATION_SEARCH_MAX_LENGTH = 100;
export const NOTIFICATION_SEARCH_DEBOUNCE_MS = 300;

export const NOTIFICATION_LOAD_STATUS = {
  IDLE: 'idle',
  LOADING: 'loading',
  READY: 'ready',
  ERROR: 'error',
} as const;

export type NotificationLoadStatus =
  (typeof NOTIFICATION_LOAD_STATUS)[keyof typeof NOTIFICATION_LOAD_STATUS];

export const ROLE_NOTIFICATION_CATEGORIES: Record<Role, readonly NotificationCategory[]> = {
  [ROLE.CLIENT]: [
    NOTIFICATION_CATEGORY.ORDERS,
    NOTIFICATION_CATEGORY.PAYMENTS,
    NOTIFICATION_CATEGORY.CHAT,
    NOTIFICATION_CATEGORY.SUPPORT,
    NOTIFICATION_CATEGORY.SECURITY,
  ],
  [ROLE.COURIER]: [
    NOTIFICATION_CATEGORY.ORDERS,
    NOTIFICATION_CATEGORY.CHAT,
    NOTIFICATION_CATEGORY.SUPPORT,
    NOTIFICATION_CATEGORY.REVIEWS,
    NOTIFICATION_CATEGORY.SECURITY,
  ],
  [ROLE.MANAGER]: [
    NOTIFICATION_CATEGORY.ORDERS,
    NOTIFICATION_CATEGORY.SUPPORT,
    NOTIFICATION_CATEGORY.OPERATIONS,
    NOTIFICATION_CATEGORY.SECURITY,
  ],
  [ROLE.ADMIN]: [NOTIFICATION_CATEGORY.SECURITY],
};

export const NOTIFICATION_CATEGORY_LABELS: Record<NotificationCategory, string> = {
  [NOTIFICATION_CATEGORY.ORDERS]: 'Заказы',
  [NOTIFICATION_CATEGORY.PAYMENTS]: 'Оплата',
  [NOTIFICATION_CATEGORY.CHAT]: 'Чат',
  [NOTIFICATION_CATEGORY.SUPPORT]: 'Поддержка',
  [NOTIFICATION_CATEGORY.REVIEWS]: 'Отзывы',
  [NOTIFICATION_CATEGORY.OPERATIONS]: 'Операции',
  [NOTIFICATION_CATEGORY.SECURITY]: 'Безопасность',
};

export const NOTIFICATION_STATUS_LABELS: Record<NotificationReadStatusFilter, string> = {
  [NOTIFICATION_READ_STATUS_FILTER.ALL]: 'Все',
  [NOTIFICATION_READ_STATUS_FILTER.UNREAD]: 'Непрочитанные',
  [NOTIFICATION_READ_STATUS_FILTER.READ]: 'Прочитанные',
};

export const NOTIFICATION_PERIOD_LABELS: Record<NotificationPeriodFilter, string> = {
  [NOTIFICATION_PERIOD_FILTER.ALL]: 'За всё время',
  [NOTIFICATION_PERIOD_FILTER.TODAY]: 'Сегодня',
  [NOTIFICATION_PERIOD_FILTER.DAYS_7]: '7 дней',
  [NOTIFICATION_PERIOD_FILTER.DAYS_30]: '30 дней',
};

export const NOTIFICATION_SORT_LABELS: Record<NotificationSortOption, string> = {
  [NOTIFICATION_SORT_OPTION.NEWEST]: 'Сначала новые',
  [NOTIFICATION_SORT_OPTION.OLDEST]: 'Сначала старые',
};

const UNREAD_COUNT_FORMS: PluralForms = {
  one: 'непрочитанное',
  few: 'непрочитанных',
  many: 'непрочитанных',
};

export const NOTIFICATION_TEXTS = {
  PAGE_TITLE: UI_TEXTS.NOTIFICATIONS,
  PREVIEW_TITLE: 'Последние уведомления',
  VIEW_ALL: 'Все уведомления',
  MARK_ALL_READ: 'Прочитать все',
  MARKING_ALL_READ: 'Отмечаем...',
  SELECT_MODE_ENTER: 'Выбрать',
  SELECT_MODE_EXIT: 'Отмена',
  SELECT_ALL_LOADED: 'Выбрать все показанные',
  CLEAR_SELECTION: 'Снять выбор',
  MARK_SELECTED_READ: 'Прочитать выбранные',
  MARKING_SELECTED_READ: 'Отмечаем выбранные...',
  SELECTION_BAR_LABEL: 'Массовые действия с уведомлениями',
  LOAD_MORE: 'Показать ещё',
  LOADING_MORE: 'Загружаем...',
  FILTER_GROUP_LABEL: 'Категории уведомлений',
  STATUS_FILTER_LABEL: 'Статус',
  PERIOD_FILTER_LABEL: 'Период',
  SORT_LABEL: 'Сортировка',
  SEARCH_LABEL: 'Поиск уведомлений',
  SEARCH_PLACEHOLDER: 'Поиск по заголовку, тексту или № заказа',
  SEARCH_CLEAR: 'Очистить поиск',
  FILTERS_BUTTON: 'Фильтры',
  FILTERS_SHEET_TITLE: 'Фильтры и сортировка',
  APPLY_FILTERS: 'Применить',
  RESET_FILTERS: 'Сбросить фильтры',
  FILTER_ALL: 'Все',
  DATE_TODAY: 'Сегодня',
  DATE_YESTERDAY: 'Вчера',
  EMPTY_TITLE: 'Пока нет уведомлений',
  EMPTY_DESCRIPTION:
    'Здесь будут появляться важные события по вашим заказам, обращениям и безопасности аккаунта',
  EMPTY_FILTER_TITLE: 'Ничего не найдено',
  EMPTY_FILTER_DESCRIPTION: 'Попробуйте изменить параметры поиска или сбросить фильтры',
  PREVIEW_EMPTY_DESCRIPTION: 'Новые уведомления появятся здесь сразу после событий',
  LOAD_ERROR: 'Не удалось загрузить уведомления',
  MARK_READ_ERROR: 'Не удалось отметить уведомление прочитанным',
  MARK_SELECTED_READ_ERROR: 'Не удалось отметить выбранные уведомления прочитанными',
  MARK_ALL_READ_ERROR: 'Не удалось отметить все уведомления прочитанными',
  UNREAD_ITEM_BADGE: 'Новое уведомление',
  formatSelectedCount: (count: number): string => `Выбрано: ${count}`,
  formatSelectionLimitNotice: (maxCount: number): string =>
    `За один раз можно отметить не более ${maxCount} уведомлений`,
  formatItemSelectionLabel: (title: string): string => `Выбрать уведомление: ${title}`,
  formatBellLabel: (unreadCount: number): string =>
    unreadCount > 0 ? `${UI_TEXTS.NOTIFICATIONS}: ${unreadCount}` : UI_TEXTS.NOTIFICATIONS,
  formatUnreadSubtitle: (unreadCount: number): string =>
    unreadCount > 0
      ? `${formatCount(unreadCount)} ${pluralize(unreadCount, UNREAD_COUNT_FORMS)}`
      : 'Все прочитаны',
  formatUnreadBadgeLabel: (unreadCount: number): string =>
    `${formatCount(unreadCount)} ${pluralize(unreadCount, UNREAD_COUNT_FORMS)}`,
} as const;

export function isNotificationCategoryAllowedForRole(
  role: Role,
  category: NotificationCategory,
): boolean {
  return ROLE_NOTIFICATION_CATEGORIES[role].includes(category);
}
