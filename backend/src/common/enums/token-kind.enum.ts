export const TOKEN_KIND_VALUES = ['invite', 'reset', 'recovery'] as const;

export type TokenKind = (typeof TOKEN_KIND_VALUES)[number];

export const TOKEN_KIND = {
  INVITE: 'invite',
  RESET: 'reset',
  RECOVERY: 'recovery',
} as const satisfies Record<string, TokenKind>;
