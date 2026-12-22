import { http, type HttpOptions, sendOk } from '@/shared/api';
import { runWithSessionRotation } from '@/shared/realtime';
import { useAuthStore } from '@/shared/session';
import {
  type ChangePasswordInput,
  type EmailChangeRequestInput,
  type EmailChangeStatusResponse,
  emailChangeStatusSchema,
  messageResponseSchema,
  type OAuthProvider,
  oauthLinkStartSchema,
  type ProfileResponse,
  profileSchema,
  type ReauthConfirmInput,
  type ReauthRequestInput,
  type ReauthResponse,
  reauthResponseSchema,
  type UpdateProfileInput,
} from './profile-schemas';

export {
  OAUTH_PROVIDER_VALUES,
  REAUTH_OPERATION,
  toAuthUser,
  type EmailChangeStatusResponse,
  type OAuthProvider,
  type PendingEmailChange,
  type ProfileResponse,
  type ReauthOperation,
  type ReauthRequestInput,
  type ReauthResponse,
  type UpdateProfileInput,
} from './profile-schemas';

export const PROFILE_API_PATHS = {
  ROOT: '/profile',
  AVATAR: '/profile/avatar',
  REAUTH_REQUEST: '/profile/reauth/request',
  REAUTH_RESEND: '/profile/reauth/resend',
  REAUTH_CONFIRM: '/profile/reauth/confirm',
  EMAIL_CHANGE_REQUEST: '/profile/email-change/request',
  EMAIL_CHANGE_RESEND: '/profile/email-change/resend',
  EMAIL_CHANGE_CONFIRM: '/profile/email-change/confirm',
  EMAIL_CHANGE_CANCEL: '/profile/email-change/cancel',
  PASSWORD_CHANGE: '/profile/password/change',
  PASSWORD_INITIAL: '/profile/password/initial',
  END_OTHER_SESSIONS: '/profile/sessions/end-others',
  signInMethodStart: (provider: OAuthProvider): string =>
    `/profile/sign-in-methods/oauth/${provider}/start`,
  signInMethodUnlink: (provider: OAuthProvider): string =>
    `/profile/sign-in-methods/oauth/${provider}`,
} as const;

const ALLOWED_OAUTH_LINK_PATHS: Record<OAuthProvider, string> = {
  google: '/api/auth/google/link',
  yandex: '/api/auth/yandex/link',
};

export async function getProfile(options: HttpOptions = {}): Promise<ProfileResponse> {
  return profileSchema.parse(await http.get(PROFILE_API_PATHS.ROOT, options));
}

export async function updateProfile(input: UpdateProfileInput): Promise<ProfileResponse> {
  return profileSchema.parse(await http.patch(PROFILE_API_PATHS.ROOT, input));
}

export async function requestReauth(input: ReauthRequestInput): Promise<ReauthResponse> {
  return reauthResponseSchema.parse(await http.post(PROFILE_API_PATHS.REAUTH_REQUEST, input));
}

export async function resendReauth(input: ReauthRequestInput): Promise<ReauthResponse> {
  return reauthResponseSchema.parse(await http.post(PROFILE_API_PATHS.REAUTH_RESEND, input));
}

export async function confirmReauth(input: ReauthConfirmInput): Promise<ReauthResponse> {
  return reauthResponseSchema.parse(await http.post(PROFILE_API_PATHS.REAUTH_CONFIRM, input));
}

export async function requestEmailChange(
  input: EmailChangeRequestInput,
): Promise<EmailChangeStatusResponse> {
  return emailChangeStatusSchema.parse(
    await http.post(PROFILE_API_PATHS.EMAIL_CHANGE_REQUEST, input),
  );
}

export async function resendEmailChange(): Promise<EmailChangeStatusResponse> {
  return emailChangeStatusSchema.parse(await http.post(PROFILE_API_PATHS.EMAIL_CHANGE_RESEND));
}

export async function confirmEmailChange(code: string): Promise<ProfileResponse> {
  return runWithSessionRotation(async () => {
    const profile = profileSchema.parse(
      await http.post(PROFILE_API_PATHS.EMAIL_CHANGE_CONFIRM, { code }),
    );
    useAuthStore.getState().notifySessionReplaced();
    return profile;
  });
}

export async function cancelEmailChange(): Promise<EmailChangeStatusResponse> {
  return emailChangeStatusSchema.parse(await http.post(PROFILE_API_PATHS.EMAIL_CHANGE_CANCEL));
}

export async function changePassword(input: ChangePasswordInput): Promise<string> {
  return runWithSessionRotation(async () => {
    const response = messageResponseSchema.parse(
      await http.post(PROFILE_API_PATHS.PASSWORD_CHANGE, input),
    );
    useAuthStore.getState().notifySessionReplaced();

    return response.message;
  });
}

export async function setInitialPassword(password: string): Promise<ProfileResponse> {
  return runWithSessionRotation(async () => {
    const profile = profileSchema.parse(
      await http.post(PROFILE_API_PATHS.PASSWORD_INITIAL, { password }),
    );
    useAuthStore.getState().notifySessionReplaced();
    return profile;
  });
}

export async function endOtherSessions(currentPassword?: string): Promise<string> {
  return runWithSessionRotation(async () => {
    const body = currentPassword === undefined ? {} : { currentPassword };
    const response = messageResponseSchema.parse(
      await http.post(PROFILE_API_PATHS.END_OTHER_SESSIONS, body),
    );
    useAuthStore.getState().notifySessionReplaced();

    return response.message;
  });
}

export async function uploadAvatar(
  file: File,
  options: HttpOptions = {},
): Promise<ProfileResponse> {
  const formData = new FormData();
  formData.append('file', file);

  return profileSchema.parse(await http.post(PROFILE_API_PATHS.AVATAR, formData, options));
}

export async function deleteAvatar(options: HttpOptions = {}): Promise<ProfileResponse> {
  return profileSchema.parse(await http.delete(PROFILE_API_PATHS.AVATAR, options));
}

export async function startProfileOAuthLink(provider: OAuthProvider): Promise<string> {
  const parsed = oauthLinkStartSchema.parse(
    await http.post(PROFILE_API_PATHS.signInMethodStart(provider), {}),
  );
  if (parsed.redirectUrl !== ALLOWED_OAUTH_LINK_PATHS[provider]) {
    throw new Error('Unexpected OAuth link redirect URL');
  }
  return parsed.redirectUrl;
}

export async function unlinkProfileOAuth(provider: OAuthProvider): Promise<ProfileResponse> {
  const response = await sendOk(PROFILE_API_PATHS.signInMethodUnlink(provider), {
    method: 'DELETE',
    body: {},
  });
  return profileSchema.parse(await response.json());
}
