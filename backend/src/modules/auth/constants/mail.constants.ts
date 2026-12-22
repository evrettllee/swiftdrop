import { REAUTH_OPERATION, type ReauthOperation } from '@/common/enums/reauth-operation.enum';
import { ROLE } from '@/common/enums/role.enum';

export const SET_PASSWORD_PATH = '/set-password';
export const EMAIL_ASSETS_PUBLIC_PATH = '/email';

export const EMAIL_ASSET_FILES = {
  LOGO_MARK: 'swiftdrop-logo-mark.png',
  LOCK_RECOVERY: 'illu-lock-recovery.gif',
  PERSON_INVITE: 'illu-person-invite.gif',
  KEY_ADMIN_RESET: 'illu-key-admin-reset.gif',
  MAIL_VERIFY: 'illu-mail-verify.gif',
  MAIL_CHANGE: 'illu-mail-change.gif',
  SHIELD_REAUTH: 'illu-shield-reauth.gif',
  SHIELD_ALERT_STATIC: 'illu-shield-alert-static.png',
} as const;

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
  [REAUTH_OPERATION.LINK_OAUTH]: 'подключения способа входа',
  [REAUTH_OPERATION.UNLINK_OAUTH]: 'отключения способа входа',
};

export const AUTH_MAIL_TEXTS = {
  BRAND_SWIFT: 'Swift',
  BRAND_DROP: 'Drop',
  FOOTER: 'SwiftDrop: сервис доставки',
  ACTION_FALLBACK_LABEL: 'Если кнопка не работает, откройте ссылку:',
  GREETING: (firstName: string) => `Здравствуйте, ${firstName}!`,
  EXPIRY: (expiresAt: string) => `Ссылка действует до ${expiresAt} и только один раз.`,
  BUTTON: 'Создать пароль',
  INVITATION: {
    SUBJECT: 'Приглашение в SwiftDrop',
    HEADING: 'Приглашение в SwiftDrop',
    PREHEADER: 'Приглашение в команду SwiftDrop. Создайте пароль, ссылка действует 72 часа.',
    INTRO: (roleLabel: string, hours: number) =>
      `Вас пригласили в SwiftDrop как ${roleLabel}. Создайте пароль по ссылке, она действует ${hours} часа:`,
    OUTRO: 'Если вы не ждали это письмо, просто проигнорируйте его.',
  },
  PASSWORD_RESET_BY_ADMIN: {
    SUBJECT: 'Новый пароль для SwiftDrop',
    HEADING: 'Новый пароль для входа',
    PREHEADER: 'Администратор сбросил ваш пароль в SwiftDrop. Задайте новый пароль по ссылке.',
    INTRO: 'Администратор сбросил ваш пароль, старый больше не работает.',
    ACTION: 'Создайте новый по ссылке:',
  },
  PASSWORD_RECOVERY: {
    SUBJECT: 'Восстановление пароля SwiftDrop',
    HEADING: 'Восстановление пароля',
    PREHEADER: 'Одноразовая ссылка для восстановления пароля SwiftDrop. Действует 30 минут.',
    INTRO: 'Вы запросили восстановление пароля для аккаунта SwiftDrop.',
    ACTION: 'Установите новый пароль по ссылке:',
    BUTTON: 'Сбросить пароль',
    EXPIRY: (expiresAt: string, minutes: number) =>
      `Ссылка действует ${minutes} минут (до ${expiresAt}) и только один раз.`,
    OUTRO: 'Если вы не запрашивали восстановление пароля, просто проигнорируйте это письмо.',
  },
  EMAIL_VERIFICATION: {
    SUBJECT: 'Подтверждение email в SwiftDrop',
    HEADING: 'Подтверждение email',
    PREHEADER: 'Одноразовый код для подтверждения email в SwiftDrop. Действует 10 минут.',
    INTRO: 'Введите этот код для подтверждения email в SwiftDrop:',
    EXPIRY: (expiresAt: string, minutes: number) =>
      `Код действует ${minutes} минут (до ${expiresAt}). Никому не сообщайте этот код.`,
    OUTRO:
      'Если вы не регистрировались в SwiftDrop и не запрашивали код подтверждения, просто проигнорируйте это письмо.',
  },
  EMAIL_CHANGE: {
    SUBJECT: 'Подтверждение нового email в SwiftDrop',
    HEADING: 'Подтверждение нового email',
    PREHEADER: 'Одноразовый код для подтверждения нового email в SwiftDrop. Действует 10 минут.',
    INTRO:
      'Вы запросили смену email в аккаунте SwiftDrop. Введите этот код для подтверждения нового адреса:',
    EXPIRY: (expiresAt: string, minutes: number) =>
      `Код действует ${minutes} минут (до ${expiresAt}). Никому не сообщайте этот код.`,
    OUTRO: 'Если вы не запрашивали смену email в SwiftDrop, просто проигнорируйте это письмо.',
  },
  IDENTITY_VERIFICATION: {
    SUBJECT: 'Подтверждение личности в SwiftDrop',
    HEADING: 'Подтверждение личности',
    PREHEADER: 'Одноразовый код подтверждения личности в SwiftDrop. Действует 10 минут.',
    INTRO: (operationLabel: string) =>
      `Вы запросили подтверждение личности для ${operationLabel} в аккаунте SwiftDrop. Введите этот одноразовый код:`,
    EXPIRY: (expiresAt: string, minutes: number) =>
      `Код действует ${minutes} минут (до ${expiresAt}). Никому не сообщайте этот код.`,
    OUTRO:
      'Если вы не запрашивали эту операцию в SwiftDrop, срочно проверьте активные сеансы и настройки безопасности.',
  },
  SECURITY_ALERT_EMAIL_CHANGED: {
    SUBJECT: 'Email в SwiftDrop изменён',
    HEADING: 'Email в аккаунте изменён',
    PREHEADER: 'Адрес электронной почты вашего аккаунта SwiftDrop был успешно изменён.',
    INTRO: 'Адрес электронной почты вашего аккаунта SwiftDrop был успешно изменён.',
    OUTRO:
      'Если это были не вы, немедленно обратитесь в поддержку SwiftDrop и смените пароль от связанной почты.',
  },
} as const;

export const AUTH_MAIL_STYLE = {
  CANVAS: '#FCFCFD',
  CANVAS_DARK: '#171718',
  SURFACE_MUTED: '#F3F4F6',
  SURFACE_MUTED_DARK: '#252527',
  CARD_BORDER: '#E5E7EB',
  CARD_BORDER_DARK: '#2A2A2D',
  TEXT: '#111827',
  TEXT_DARK: '#EDEDED',
  BODY_TEXT: '#374151',
  BODY_TEXT_DARK: '#D4D4D8',
  MUTED_TEXT: '#6B7280',
  MUTED_TEXT_DARK: '#9A9AA0',
  ACCENT: '#1E3A8A',
  ACCENT_DARK: '#9DB2F2',
  CTA_DARK: '#3557C8',
  ON_ACCENT: '#F9FAFB',
  FONT_FAMILY: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif",
  MONO_FONT_FAMILY: "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace",
} as const;
