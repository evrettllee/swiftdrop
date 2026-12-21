import { z } from 'zod';
import { dateSchema } from '@/shared/api';
import { type AuthUser, ROLE_VALUES } from '@/shared/session';

export const OAUTH_PROVIDER_VALUES = ['google', 'yandex'] as const;
export type OAuthProvider = (typeof OAUTH_PROVIDER_VALUES)[number];

export const REAUTH_OPERATION = {
  CHANGE_EMAIL: 'change_email',
  SET_PASSWORD: 'set_password',
  END_SESSIONS: 'end_sessions',
  LINK_OAUTH: 'link_oauth',
  UNLINK_OAUTH: 'unlink_oauth',
} as const;

export type ReauthOperation = (typeof REAUTH_OPERATION)[keyof typeof REAUTH_OPERATION];

export const pendingEmailChangeSchema = z.object({
  targetEmail: z.string(),
  expiresAt: dateSchema,
});

export type PendingEmailChange = z.infer<typeof pendingEmailChangeSchema>;

export const profileSchema = z.object({
  userId: z.number(),
  firstName: z.string(),
  lastName: z.string(),
  email: z.string(),
  phone: z.string().nullable(),
  role: z.enum(ROLE_VALUES),
  avatarUrl: z.string().nullable(),
  emailVerified: z.boolean(),
  hasPassword: z.boolean(),
  oauthProviders: z.array(z.enum(OAUTH_PROVIDER_VALUES)),
  pendingEmailChange: pendingEmailChangeSchema.nullable(),
  createdAt: dateSchema,
  lastLoginAt: dateSchema.nullable(),
});

export type ProfileResponse = z.infer<typeof profileSchema>;

export const messageResponseSchema = z.object({
  message: z.string(),
});

export const reauthResponseSchema = z.object({
  message: z.string(),
  operation: z.enum([
    REAUTH_OPERATION.CHANGE_EMAIL,
    REAUTH_OPERATION.SET_PASSWORD,
    REAUTH_OPERATION.END_SESSIONS,
    REAUTH_OPERATION.LINK_OAUTH,
    REAUTH_OPERATION.UNLINK_OAUTH,
  ]),
  expiresAt: dateSchema,
});

export const oauthLinkStartSchema = z.object({
  redirectUrl: z
    .string()
    .refine((url) => url === '/api/auth/google/link' || url === '/api/auth/yandex/link'),
});

export type ReauthResponse = z.infer<typeof reauthResponseSchema>;

export const emailChangeStatusSchema = z.object({
  message: z.string(),
  pendingEmailChange: pendingEmailChangeSchema.nullable(),
});

export type EmailChangeStatusResponse = z.infer<typeof emailChangeStatusSchema>;

export type UpdateProfileInput = {
  firstName?: string;
  lastName?: string;
  phone?: string;
};

export type ReauthRequestInput = {
  operation: ReauthOperation;
  targetEmail?: string;
};

export type ReauthConfirmInput = ReauthRequestInput & {
  code: string;
};

export type EmailChangeRequestInput = {
  newEmail: string;
  currentPassword?: string;
};

export type ChangePasswordInput = {
  currentPassword: string;
  newPassword: string;
};

export function toAuthUser(profile: ProfileResponse): AuthUser {
  return {
    userId: profile.userId,
    firstName: profile.firstName,
    lastName: profile.lastName,
    email: profile.email,
    phone: profile.phone,
    role: profile.role,
    emailVerified: profile.emailVerified,
    avatarUrl: profile.avatarUrl,
  };
}
