import { OAUTH_LINK_ERROR_CODES } from '@/shared/api';
import type { OAuthProvider } from '../api/profile-api';

export const OAUTH_QUERY_PARAMS = {
  LINKED: 'oauth_linked',
  ERROR: 'oauth_link_error',
} as const;

export const PROVIDER_TITLE: Record<OAuthProvider, string> = {
  google: 'Google',
  yandex: 'Яндекс',
};

export const SIGN_IN_METHODS_TEXTS = {
  SECTION_TITLE: 'Способы входа',
  PASSWORD_ROW_TITLE: 'Email и пароль',
  PASSWORD_SET: 'Пароль установлен',
  PASSWORD_UNSET: 'Пароль не задан',
  PASSWORD_CHANGE: 'Сменить пароль',
  PASSWORD_CREATE: 'Создать пароль',
  CONNECTED: 'Подключён',
  DISCONNECTED: 'Не подключён',
  CONNECT_BUTTON: 'Подключить',
  DISCONNECT_BUTTON: 'Отключить',
  LAST_METHOD_NOTICE:
    'Чтобы отключить этот способ входа, сначала создайте пароль или подключите другой сервис.',
  CONNECT_DIALOG_TITLE: (provider: OAuthProvider): string =>
    `Подключить ${PROVIDER_TITLE[provider]}?`,
  CONNECT_CONFIRM_BUTTON: 'Подключить',
  CONNECT_CONFIRMING: 'Переходим…',
  DISCONNECT_DIALOG_TITLE: (provider: OAuthProvider): string =>
    `Отключить ${PROVIDER_TITLE[provider]}?`,
  DISCONNECT_DIALOG_DESC: (provider: OAuthProvider): string =>
    `После отключения вы не сможете входить через ${PROVIDER_TITLE[provider]}.`,
  DISCONNECT_CONFIRM_BUTTON: 'Отключить',
  DISCONNECT_CONFIRMING: 'Отключаем…',
  OTP_SEND_BUTTON: 'Отправить код',
  OTP_SEND_INTRO: (email: string): string => `Отправим код подтверждения на ${email}.`,
  OTP_SENT_INTRO: (email: string): string => `Код отправлен на ${email}.`,
  VERIFY_EMAIL_FIRST_NOTICE:
    'Подтвердите электронную почту в блоке «Личные данные», чтобы подключать или отключать сервисы.',
  LINKED_TOAST_TITLE: 'Способ входа подключён',
  LINKED_TOAST_TEXT: (provider: OAuthProvider): string =>
    `Вход через ${PROVIDER_TITLE[provider]} подключён к вашему аккаунту.`,
  UNLINKED_TOAST_TITLE: 'Способ входа отключён',
  UNLINKED_TOAST_TEXT: (provider: OAuthProvider): string =>
    `Вход через ${PROVIDER_TITLE[provider]} отключён.`,
  LINK_ERROR_TOAST_TITLE: 'Не удалось подключить способ входа',
  GENERIC_ERROR: 'Не удалось выполнить операцию. Попробуйте ещё раз.',
} as const;

export const PROFILE_OAUTH_ERROR_MESSAGES: Record<string, string> = {
  [OAUTH_LINK_ERROR_CODES.PROVIDER_CONFLICT]:
    'Этот внешний аккаунт уже привязан к другому пользователю SwiftDrop.',
  [OAUTH_LINK_ERROR_CODES.ALREADY_LINKED]: 'Этот способ входа уже подключён к вашему аккаунту.',
  [OAUTH_LINK_ERROR_CODES.SESSION_MISMATCH]: 'Сессия изменилась или истекла. Повторите попытку.',
  [OAUTH_LINK_ERROR_CODES.INELIGIBLE_ROLE]:
    'Подключение внешних способов входа недоступно для этой роли.',
  [OAUTH_LINK_ERROR_CODES.LAST_METHOD]: SIGN_IN_METHODS_TEXTS.LAST_METHOD_NOTICE,
};
