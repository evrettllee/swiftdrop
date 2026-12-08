export const REAUTH_OPERATION_VALUES = ['change_email', 'set_password', 'end_sessions'] as const;

export type ReauthOperation = (typeof REAUTH_OPERATION_VALUES)[number];

export const REAUTH_OPERATION = {
  CHANGE_EMAIL: 'change_email',
  SET_PASSWORD: 'set_password',
  END_SESSIONS: 'end_sessions',
} as const satisfies Record<string, ReauthOperation>;
