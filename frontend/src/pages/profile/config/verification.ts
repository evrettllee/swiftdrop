import { MS_PER_SECOND } from '@/shared/config';

export const EMAIL_OTP_LENGTH = 6;
export const SECONDS_PER_MINUTE = 60;
export const COOLDOWN_TICK_MS = MS_PER_SECOND;
export const RESEND_COOLDOWN_PREFIX = 'Код уже отправлен';
export const ATTEMPTS_EXHAUSTED_PREFIX = 'Превышено количество попыток';
export const EMAIL_VERIFICATION_TOAST_KEY = 'email-verification';

const COUNTER_PAD_LENGTH = 2;

export const EMAIL_VERIFICATION_TEXTS = {
  STATUS_VERIFIED: 'Подтверждён',
  STATUS_UNVERIFIED: 'Не подтверждён',
  BANNER_TITLE: 'Email не подтверждён',
  BANNER_TEXT:
    'Подтвердите адрес 6-значным кодом из письма, чтобы восстанавливать пароль и защищать аккаунт.',
  ACTION_ENTER_CODE: 'Ввести код',
  ACTION_RESEND: 'Отправить код повторно',
  ACTION_RESENDING: 'Отправляем код',
  DIALOG_TITLE: 'Подтверждение email',
  dialogIntro: (email: string): string =>
    `Мы отправили 6-значный код подтверждения на ${email}. Код действует 10 минут.`,
  CODE_LABEL: 'Код из письма',
  CODE_HINT: 'Можно вставить код целиком из буфера обмена.',
  SUBMIT: 'Подтвердить',
  SUBMITTING: 'Проверяем код',
  CANCEL: 'Отмена',
  DIALOG_RESEND: 'Отправить повторно',
  COOLDOWN_READY: 'Можно запросить новый код',
  formatCooldown: (seconds: number): string => {
    const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
    const remainder = String(seconds % SECONDS_PER_MINUTE).padStart(COUNTER_PAD_LENGTH, '0');

    return `Повторная отправка через ${minutes}:${remainder}`;
  },
  VERIFIED_TOAST_TITLE: 'Email подтверждён',
  VERIFIED_TOAST_TEXT: 'Адрес электронной почты успешно подтверждён.',
  RESENT_TOAST_TITLE: 'Код отправлен',
  RESENT_TOAST_TEXT: 'Новый 6-значный код подтверждения отправлен на ваш email.',
  OTP_INVALID_FORMAT: 'Введите 6-значный цифровой код',
  LOCKED_WARNING_TITLE: 'После 5 ошибок код блокируется',
} as const;
