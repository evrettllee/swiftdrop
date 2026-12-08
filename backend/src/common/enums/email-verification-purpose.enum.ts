export const EMAIL_VERIFICATION_PURPOSE_VALUES = ['verify_email', 'change_email'] as const;

export type EmailVerificationPurpose = (typeof EMAIL_VERIFICATION_PURPOSE_VALUES)[number];

export const EMAIL_VERIFICATION_PURPOSE = {
  VERIFY_EMAIL: 'verify_email',
  CHANGE_EMAIL: 'change_email',
} as const satisfies Record<string, EmailVerificationPurpose>;
