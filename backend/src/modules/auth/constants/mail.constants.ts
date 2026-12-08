import { REAUTH_OPERATION, type ReauthOperation } from '@/common/enums/reauth-operation.enum';
import { ROLE } from '@/common/enums/role.enum';

export const SET_PASSWORD_PATH = '/set-password';

export const INVITABLE_ROLES = [ROLE.COURIER, ROLE.MANAGER] as const;

export type InvitableRole = (typeof INVITABLE_ROLES)[number];

export const INVITATION_ROLE_LABELS: Record<InvitableRole, string> = {
  [ROLE.COURIER]: 'курьера',
  [ROLE.MANAGER]: 'менеджера',
};

export const IDENTITY_VERIFICATION_OPERATION_LABELS: Record<ReauthOperation, string> = {
  [REAUTH_OPERATION.CHANGE_EMAIL]: 'смены email',
  [REAUTH_OPERATION.SET_PASSWORD]: 'создания пароля',
  [REAUTH_OPERATION.END_SESSIONS]: 'завершения других сеансов',
};

export const AUTH_MAIL_TEXTS = {
  GREETING: (firstName: string) => `Здравствуйте, ${firstName}!`,
  EXPIRY: (expiresAt: string) => `Ссылка действует до ${expiresAt} и только один раз.`,
  BUTTON: 'Создать пароль',
  INVITATION: {
    SUBJECT: 'Приглашение в SwiftDrop',
    INTRO: (roleLabel: string, hours: number) =>
      `Вас пригласили в SwiftDrop как ${roleLabel}. Создайте пароль по ссылке, она действует ${hours} часа:`,
    OUTRO: 'Если вы не ждали это письмо, просто проигнорируйте его.',
  },
  PASSWORD_RESET_BY_ADMIN: {
    SUBJECT: 'Новый пароль для SwiftDrop',
    INTRO: 'Администратор сбросил ваш пароль, старый больше не работает.',
    ACTION: 'Создайте новый по ссылке:',
  },
  PASSWORD_RECOVERY: {
    SUBJECT: 'Восстановление пароля SwiftDrop',
    INTRO: 'Вы запросили восстановление пароля для аккаунта SwiftDrop.',
    ACTION: 'Установите новый пароль по ссылке:',
    BUTTON: 'Сбросить пароль',
    EXPIRY: (expiresAt: string, minutes: number) =>
      `Ссылка действует ${minutes} минут (до ${expiresAt}) и только один раз.`,
    OUTRO: 'Если вы не запрашивали восстановление пароля, просто проигнорируйте это письмо.',
  },
  EMAIL_VERIFICATION: {
    SUBJECT: 'Подтверждение email в SwiftDrop',
    INTRO: 'Введите этот код для подтверждения email в SwiftDrop:',
    EXPIRY: (expiresAt: string, minutes: number) =>
      `Код действует ${minutes} минут (до ${expiresAt}). Никому не сообщайте этот код.`,
    OUTRO:
      'Если вы не регистрировались в SwiftDrop и не запрашивали код подтверждения, просто проигнорируйте это письмо.',
  },
  EMAIL_CHANGE: {
    SUBJECT: 'Подтверждение нового email в SwiftDrop',
    INTRO:
      'Вы запросили смену email в аккаунте SwiftDrop. Введите этот код для подтверждения нового адреса:',
    EXPIRY: (expiresAt: string, minutes: number) =>
      `Код действует ${minutes} минут (до ${expiresAt}). Никому не сообщайте этот код.`,
    OUTRO: 'Если вы не запрашивали смену email в SwiftDrop, просто проигнорируйте это письмо.',
  },
  IDENTITY_VERIFICATION: {
    SUBJECT: 'Подтверждение личности в SwiftDrop',
    INTRO: (operationLabel: string) =>
      `Вы запросили подтверждение личности для ${operationLabel} в аккаунте SwiftDrop. Введите этот одноразовый код:`,
    EXPIRY: (expiresAt: string, minutes: number) =>
      `Код действует ${minutes} минут (до ${expiresAt}). Никому не сообщайте этот код.`,
    OUTRO:
      'Если вы не запрашивали эту операцию в SwiftDrop, срочно проверьте активные сеансы и настройки безопасности.',
  },
  SECURITY_ALERT_EMAIL_CHANGED: {
    SUBJECT: 'Email в SwiftDrop изменён',
    INTRO: 'Адрес электронной почты вашего аккаунта SwiftDrop был успешно изменён.',
    OUTRO:
      'Если это были не вы, немедленно обратитесь в поддержку SwiftDrop и смените пароль от связанной почты.',
  },
} as const;

export const AUTH_MAIL_STYLE = {
  PAGE_BACKGROUND: '#F9FAFB',
  CARD_BACKGROUND: '#FCFCFD',
  CARD_BORDER: '#E5E7EB',
  TEXT: '#111827',
  MUTED_TEXT: '#6B7280',
  BUTTON_BACKGROUND: '#1E3A8A',
  BUTTON_TEXT: '#F9FAFB',
  BUTTON_RADIUS: '8px',
  BUTTON_PADDING: '12px 16px',
  FONT_FAMILY: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif",
} as const;
