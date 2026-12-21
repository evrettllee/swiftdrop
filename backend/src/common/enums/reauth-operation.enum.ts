export const REAUTH_OPERATION_VALUES = [
  'change_email',
  'set_password',
  'end_sessions',
  'link_oauth',
  'unlink_oauth',
] as const;

export type ReauthOperation = (typeof REAUTH_OPERATION_VALUES)[number];

export const REAUTH_OPERATION = {
  CHANGE_EMAIL: 'change_email',
  SET_PASSWORD: 'set_password',
  END_SESSIONS: 'end_sessions',
  LINK_OAUTH: 'link_oauth',
  UNLINK_OAUTH: 'unlink_oauth',
} as const satisfies Record<string, ReauthOperation>;
