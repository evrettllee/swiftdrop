import {
  ClipboardTextIcon,
  CreditCardIcon,
  HeadsetIcon,
  type Icon,
  PackageIcon,
  StarIcon,
} from '@phosphor-icons/react';
import type { ConfigurableNotificationCategory } from '@/entities/user-setting';
import { UI_TEXTS } from '@/shared/config';

export const SETTINGS_TOAST_KEY = 'user-settings-error';

export const SETTINGS_PAGE_TEXTS = {
  PAGE_TITLE: UI_TEXTS.SETTINGS,
  TABS_LABEL: 'Разделы аккаунта',
  TAB_PROFILE: UI_TEXTS.PROFILE,
  TAB_SETTINGS: UI_TEXTS.SETTINGS,
  APPEARANCE_TITLE: 'Внешний вид',
  APPEARANCE_DESCRIPTION: 'Сохраняется локально в этом браузере',
  THEME_GROUP_LABEL: 'Тема оформления',
  THEME_LIGHT: 'Светлая',
  THEME_DARK: 'Тёмная',
  NOTIFICATIONS_TITLE: 'Уведомления',
  NOTIFICATIONS_LOAD_ERROR: 'Не удалось загрузить настройки уведомлений',
  NOTIFICATIONS_SAVE_ERROR: 'Не удалось сохранить настройку',
  SAVING_STATUS: 'Сохраняем настройки',
  SAVED_STATUS: 'Настройки сохранены',
  SWITCH_ON: 'Вкл',
  SWITCH_OFF: 'Выкл',
  SECURITY_TITLE: 'Безопасность и аккаунт',
  SECURITY_DESCRIPTION: 'Обязательные уведомления о пароле, email и сеансах. Нельзя отключить.',
  SOUND_TITLE: 'Звуковые оповещения',
  SOUND_DESCRIPTION: 'Звуковой сигнал при новых сообщениях в чате и предложениях заказа',
} as const;

export type NotificationCategoryCopy = {
  title: string;
  description: string;
  icon: Icon;
};

export const NOTIFICATION_CATEGORY_META: Record<
  ConfigurableNotificationCategory,
  NotificationCategoryCopy
> = {
  orders: {
    title: 'Заказы и доставки',
    description: 'Изменения статуса заказа и назначения курьеров',
    icon: PackageIcon,
  },
  payments: {
    title: 'Оплата и возвраты',
    description: 'Успешная оплата заказа и возврат средств',
    icon: CreditCardIcon,
  },
  support: {
    title: 'Поддержка',
    description: 'Новые обращения, ответы и закрытие обращений',
    icon: HeadsetIcon,
  },
  reviews: {
    title: 'Отзывы и рейтинг',
    description: 'Новые оценки и отзывы клиентов',
    icon: StarIcon,
  },
  operations: {
    title: 'Операционные события',
    description: 'Заказы, требующие ручного назначения курьера',
    icon: ClipboardTextIcon,
  },
};
