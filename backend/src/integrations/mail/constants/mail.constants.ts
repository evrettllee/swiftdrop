export const MAIL_KIND_VALUES = [
  'invitation',
  'password_reset_by_admin',
  'password_recovery',
  'email_verification',
  'email_change',
  'identity_verification',
  'security_alert',
] as const;

export const MAIL_KIND = {
  INVITATION: 'invitation',
  PASSWORD_RESET_BY_ADMIN: 'password_reset_by_admin',
  PASSWORD_RECOVERY: 'password_recovery',
  EMAIL_VERIFICATION: 'email_verification',
  EMAIL_CHANGE: 'email_change',
  IDENTITY_VERIFICATION: 'identity_verification',
  SECURITY_ALERT: 'security_alert',
} as const satisfies Record<string, (typeof MAIL_KIND_VALUES)[number]>;

export const MAIL_UNKNOWN_ERROR_CODE = 'UNKNOWN';

export const MAIL_LOG_MESSAGES = {
  SUPPRESSED: 'Mail suppressed',
  NOT_SENT: 'Mail not sent',
} as const;
