import type { RefObject } from 'react';
import { API_ERROR_MESSAGES, getApiErrorMessage } from '@/shared/api';
import { EMAIL_VERIFICATION_RESEND_COOLDOWN_MS, useAuthStore } from '@/shared/session';
import { type ReauthRequestInput, requestReauth, resendReauth } from '../api/profile-api';
import { type ConfirmFailure, readResendFailure } from './verification-helpers';

export { runReauthConfirm } from './reauth-confirm';

export type ReauthState = {
  hasSentCode: boolean;
  code: string;
  cooldownUntilMs: number | null;
  requestError: string | null;
  confirmFailure: ConfirmFailure | null;
  isWrong: boolean;
  isRequesting: boolean;
  isResending: boolean;
  isConfirming: boolean;
};

export const INITIAL_REAUTH_STATE: ReauthState = {
  hasSentCode: false,
  code: '',
  cooldownUntilMs: null,
  requestError: null,
  confirmFailure: null,
  isWrong: false,
  isRequesting: false,
  isResending: false,
  isConfirming: false,
};

export type ReauthRunnersContext = {
  isBusyRef: RefObject<boolean>;
  inputRef: RefObject<HTMLInputElement | null>;
  payload: ReauthRequestInput;
  code: string;
  cooldownSeconds: number;
  setState: (updater: (prev: ReauthState) => ReauthState) => void;
};

export async function runReauthSend(ctx: ReauthRunnersContext): Promise<string | null> {
  if (ctx.isBusyRef.current) {
    return null;
  }
  const requestEpoch = useAuthStore.getState().sessionEpoch;
  ctx.isBusyRef.current = true;
  ctx.setState((prev) => ({
    ...prev,
    isRequesting: true,
    requestError: null,
    confirmFailure: null,
    isWrong: false,
  }));
  try {
    await requestReauth(ctx.payload);
    if (useAuthStore.getState().sessionEpoch !== requestEpoch) {
      return null;
    }
    const cooldownUntilMs = Date.now() + EMAIL_VERIFICATION_RESEND_COOLDOWN_MS;
    ctx.setState((prev) => ({
      ...prev,
      hasSentCode: true,
      code: '',
      cooldownUntilMs,
      isRequesting: false,
    }));
    return null;
  } catch (error) {
    if (useAuthStore.getState().sessionEpoch !== requestEpoch) {
      return null;
    }
    const message = getApiErrorMessage(error, API_ERROR_MESSAGES.GENERIC);
    ctx.setState((prev) => ({ ...prev, requestError: message, isRequesting: false }));
    return message;
  } finally {
    ctx.isBusyRef.current = false;
  }
}

export async function runReauthResend(ctx: ReauthRunnersContext): Promise<void> {
  if (ctx.isBusyRef.current || ctx.cooldownSeconds > 0) {
    return;
  }
  const requestEpoch = useAuthStore.getState().sessionEpoch;
  ctx.isBusyRef.current = true;
  ctx.setState((prev) => ({ ...prev, isResending: true, requestError: null }));
  try {
    await resendReauth(ctx.payload);
    if (useAuthStore.getState().sessionEpoch !== requestEpoch) {
      return;
    }
    const cooldownUntilMs = Date.now() + EMAIL_VERIFICATION_RESEND_COOLDOWN_MS;
    ctx.setState((prev) => ({
      ...prev,
      code: '',
      confirmFailure: null,
      isWrong: false,
      cooldownUntilMs,
      isResending: false,
    }));
    ctx.inputRef.current?.focus();
  } catch (error) {
    if (useAuthStore.getState().sessionEpoch !== requestEpoch) {
      return;
    }
    const failure = readResendFailure(error);
    const nextCooldown = failure.isCooldownActive
      ? Date.now() + EMAIL_VERIFICATION_RESEND_COOLDOWN_MS
      : undefined;
    ctx.setState((prev) => ({
      ...prev,
      isResending: false,
      requestError: failure.message,
      cooldownUntilMs: nextCooldown ?? prev.cooldownUntilMs,
    }));
  } finally {
    ctx.isBusyRef.current = false;
  }
}
