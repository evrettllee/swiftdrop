import { UI_TEXTS } from '@/shared/config';
import type { OAuthProvider } from '../api/profile-api';

export const OAUTH_PROVIDER_LABELS: Record<OAuthProvider, string> = {
  google: 'Google',
  yandex: 'Яндекс',
};

export const PROFILE_TEXTS = {
  PROFILE: UI_TEXTS.PROFILE,
  PROFILE_EMAIL: UI_TEXTS.EMAIL,
  PROFILE_THEME: 'Тема оформления',
  SIGN_OUT: 'Выйти из аккаунта',
  SUPPORT: UI_TEXTS.SUPPORT,
  LOAD_ERROR_TITLE: 'Не удалось загрузить данные профиля',
  RETRY: UI_TEXTS.RETRY,
  PERSONAL_SECTION_TITLE: 'Личные данные',
  PERSONAL_SAVED_TITLE: 'Данные сохранены',
  PERSONAL_SAVED_TEXT: 'Изменения профиля обновлены.',
  LABEL_FIRST_NAME: 'Имя',
  LABEL_LAST_NAME: 'Фамилия',
  LABEL_PHONE: 'Телефон',
  PHONE_HINT: 'Формат: +375 29 123-45-67',
  PHONE_EMPTY: 'Не указан',
  SAVE_CHANGES: 'Сохранить',
  SAVING_CHANGES: 'Сохраняем',
  OAUTH_SECTION_LABEL: 'Привязанный вход',
  OAUTH_NONE: 'Нет привязанных сервисов',
  EMAIL_CHANGE_ACTION: 'Изменить email',
  PENDING_EMAIL_TITLE: 'Ожидает подтверждения новый email',
  PENDING_EMAIL_RESUME: 'Ввести код',
  PENDING_EMAIL_CANCEL: 'Отменить смену',
  PENDING_EMAIL_CANCELLING: 'Отменяем',
  COURIER_SECTION_TITLE: 'Работа и рейтинг',
  COURIER_VEHICLE_CHANGE: 'Изменить транспорт',
  COURIER_NO_VEHICLE: 'Транспорт не указан',
  COURIER_RATING_LABEL: 'Рейтинг курьера',
  COURIER_RATING_EMPTY: 'Пока нет отзывов',
  COURIER_REVIEWS_ACTION: 'Все отзывы',
} as const;

export const PROFILE_TOAST_KEYS = {
  PERSONAL: 'profile-personal',
  AVATAR: 'profile-avatar',
  EMAIL_CHANGE: 'profile-email-change',
  PASSWORD: 'profile-password',
  SESSIONS: 'profile-sessions',
} as const;
