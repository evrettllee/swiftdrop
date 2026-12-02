import { UI_TEXTS } from '@/shared/config';
import { EMAIL_EXAMPLE, PERSON_VALIDATION_MESSAGES } from '@/shared/lib/person-validation';

export const FORGOT_PASSWORD_TEXTS = {
  TITLE: 'Восстановление пароля',
  SUBTITLE:
    'Введите email, на который зарегистрирован аккаунт. Если адрес подтверждён, мы отправим одноразовую ссылку на 30 минут.',
  LABEL_EMAIL: UI_TEXTS.EMAIL,
  PLACEHOLDER_EMAIL: EMAIL_EXAMPLE,
  SUBMIT: 'Отправить ссылку',
  SUBMITTING: 'Отправляем ссылку',
  BACK_TO_LOGIN: 'Вернуться ко входу',
  SENT_TITLE: 'Проверьте почту',
  sentDescription: (email: string): string =>
    `Если аккаунт с адресом ${email} зарегистрирован и email подтверждён, мы отправили ссылку для восстановления пароля. Ссылка действует 30 минут.`,
  TRY_OTHER_EMAIL: 'Отправить на другой адрес',
  EMAIL_REQUIRED: PERSON_VALIDATION_MESSAGES.EMAIL_REQUIRED,
  EMAIL_INVALID: PERSON_VALIDATION_MESSAGES.EMAIL_INVALID,
  EMAIL_TOO_LONG: PERSON_VALIDATION_MESSAGES.EMAIL_TOO_LONG,
} as const;
