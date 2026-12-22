import { OAUTH_LINK_ERROR_CODES } from '@/shared/api';
import { OAUTH_PROVIDER, type OAuthProvider } from '../api/oauth-link-api';

export const OTP_CODE_LENGTH = 6;
export const OTP_COOLDOWN_TICK_MS = 1000;

export const PROVIDER_NAMES: Record<OAuthProvider, string> = {
  [OAUTH_PROVIDER.GOOGLE]: 'Google',
  [OAUTH_PROVIDER.YANDEX]: 'Яндекс',
};

export const AUTH_LINK_TEXTS = {
  LOADING: 'Проверяем запрос на вход…',
  CONFIRM_SIGN_IN_HEADING: 'Подтвердите вход',
  OTP_SENT_DESCRIPTION: (maskedEmail: string): string =>
    `Мы отправили код подтверждения на ${maskedEmail}.`,
  PROVIDER_FUTURE_SIGN_IN: (provider: OAuthProvider): string =>
    `После подтверждения вы сможете входить в аккаунт через ${PROVIDER_NAMES[provider]}.`,
  OTP_DELIVERY_FAILED: 'Не удалось отправить код подтверждения, попробуйте позже.',
  OTP_NOT_SENT: 'Код подтверждения не был отправлен. Нажмите кнопку ниже, чтобы запросить код.',
  OTP_CODE_LABEL: 'Код подтверждения',
  OTP_CODE_HINT: 'Введите 6-значный код из письма.',
  SUBMIT_SIGN_IN: 'Войти',
  SUBMITTING_SIGN_IN: 'Входим…',
  OTP_SEND: 'Отправить код',
  OTP_SENDING: 'Отправляем код…',
  OTP_RESEND: 'Отправить код повторно',
  OTP_RESEND_WAIT: (seconds: number): string => `Отправить повторно через ${seconds} с`,
  RETURN_TO_LOGIN: 'Вернуться ко входу',
  CANCELLING: 'Возвращаем…',
  VERIFY_EMAIL_HEADING: 'Подтвердите электронную почту',
  VERIFY_EMAIL_DESCRIPTION: (provider: OAuthProvider): string =>
    `Войдите в SwiftDrop прежним способом и подтвердите почту в профиле. Затем подключите ${PROVIDER_NAMES[provider]}.`,
  EXPIRED_HEADING: 'Время подтверждения истекло',
  GENERIC_ERROR: 'Не удалось выполнить операцию. Попробуйте ещё раз.',
} as const;

export const AUTH_LINK_ERROR_MESSAGES: Record<string, string> = {
  [OAUTH_LINK_ERROR_CODES.PENDING_NOT_FOUND]:
    'Запрос на подключение не найден. Повторите вход через выбранный сервис.',
  [OAUTH_LINK_ERROR_CODES.PENDING_EXPIRED]: 'Повторите вход через выбранный сервис.',
  [OAUTH_LINK_ERROR_CODES.OTP_REQUIRED]:
    'Сначала запросите код подтверждения на электронную почту.',
  [OAUTH_LINK_ERROR_CODES.INVALID_OTP]:
    'Неверный код подтверждения. Проверьте письмо и попробуйте ещё раз.',
  [OAUTH_LINK_ERROR_CODES.TOO_MANY_ATTEMPTS]:
    'Превышено число попыток подтверждения. Повторите вход через сервис.',
  [OAUTH_LINK_ERROR_CODES.RESEND_COOLDOWN]: 'Запросить новый код можно через 60 секунд.',
  [OAUTH_LINK_ERROR_CODES.EMAIL_NOT_VERIFIED]:
    'Сначала подтвердите электронную почту в профиле после входа прежним способом.',
  [OAUTH_LINK_ERROR_CODES.METHOD_MISMATCH]: 'Выбранный способ подтверждения недоступен.',
  [OAUTH_LINK_ERROR_CODES.PROVIDER_CONFLICT]:
    'Этот внешний аккаунт уже привязан к другому пользователю SwiftDrop.',
  [OAUTH_LINK_ERROR_CODES.ALREADY_LINKED]: 'Этот способ входа уже подключён к вашему аккаунту.',
  [OAUTH_LINK_ERROR_CODES.INELIGIBLE_ROLE]:
    'Подключение внешних способов входа доступно только клиентам.',
};
