import type { RefObject } from 'react';
import { API_ERROR_MESSAGES, getApiErrorMessage } from '@/shared/api';
import { EMAIL_VERIFICATION_RESEND_COOLDOWN_MS, useAuthStore } from '@/shared/session';
import { showToast } from '@/shared/ui/toast';
import {
  cancelEmailChange,
  type PendingEmailChange,
  type ProfileResponse,
  resendEmailChange,
} from '../api/profile-api';
import { SECURITY_TEXTS } from '../config/security';
import { PROFILE_TOAST_KEYS } from '../config/texts';
import type { ConfirmFailure } from './verification-helpers';
import { readResendFailure } from './verification-helpers';

export const EMAIL_CHANGE_STAGE = {
  FORM: 'form',
  REAUTH: 'reauth',
  CONFIRM_NEW: 'confirm-new',
} as const;
export type EmailChangeStage = (typeof EMAIL_CHANGE_STAGE)[keyof typeof EMAIL_CHANGE_STAGE];

export type EmailChangeState = {
  isOpen: boolean;
  stage: EmailChangeStage;
  targetEmail: string;
  code: string;
  cooldownUntilMs: number | null;
  confirmFailure: ConfirmFailure | null;
  isWrong: boolean;
  actionError: string | null;
  isSubmitting: boolean;
  isResending: boolean;
  isCancelling: boolean;
};

export const INITIAL_EMAIL_CHANGE_STATE: EmailChangeState = {
  isOpen: false,
  stage: EMAIL_CHANGE_STAGE.FORM,
  targetEmail: '',
  code: '',
  cooldownUntilMs: null,
  confirmFailure: null,
  isWrong: false,
  actionError: null,
  isSubmitting: false,
  isResending: false,
  isCancelling: false,
};

export type EmailChangeConfirmContext = {
  isBusyRef: RefObject<boolean>;
  inputRef: RefObject<HTMLInputElement | null>;
  code: string;
  cooldownSeconds: number;
  setState: (updater: (prev: EmailChangeState) => EmailChangeState) => void;
  onProfileUpdated: (next: ProfileResponse) => void;
  onPendingUpdated: (next: PendingEmailChange | null) => void;
};

export async function runResendNewEmailOtp(ctx: EmailChangeConfirmContext): Promise<void> {
  if (ctx.isBusyRef.current || ctx.cooldownSeconds > 0) {
    return;
  }
  const requestEpoch = useAuthStore.getState().sessionEpoch;
  ctx.isBusyRef.current = true;
  ctx.setState((prev) => ({ ...prev, isResending: true, actionError: null }));
  try {
    const response = await resendEmailChange();
    if (useAuthStore.getState().sessionEpoch !== requestEpoch) {
      return;
    }
    ctx.onPendingUpdated(response.pendingEmailChange);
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
    const cooldownUntilMs = failure.isCooldownActive
      ? Date.now() + EMAIL_VERIFICATION_RESEND_COOLDOWN_MS
      : undefined;
    ctx.setState((prev) => ({
      ...prev,
      isResending: false,
      actionError: failure.message,
      cooldownUntilMs: cooldownUntilMs ?? prev.cooldownUntilMs,
    }));
  } finally {
    ctx.isBusyRef.current = false;
  }
}

export async function runCancelPendingEmail(ctx: EmailChangeConfirmContext): Promise<void> {
  if (ctx.isBusyRef.current) {
    return;
  }
  const requestEpoch = useAuthStore.getState().sessionEpoch;
  ctx.isBusyRef.current = true;
  ctx.setState((prev) => ({ ...prev, isCancelling: true, actionError: null }));
  try {
    const response = await cancelEmailChange();
    if (useAuthStore.getState().sessionEpoch !== requestEpoch) {
      return;
    }
    ctx.onPendingUpdated(response.pendingEmailChange);
    ctx.setState(() => INITIAL_EMAIL_CHANGE_STATE);
    showToast({
      key: PROFILE_TOAST_KEYS.EMAIL_CHANGE,
      variant: 'info',
      title: SECURITY_TEXTS.EMAIL_CANCELLED_TOAST_TITLE,
      text: SECURITY_TEXTS.EMAIL_CANCELLED_TOAST_TEXT,
    });
  } catch (error) {
    if (useAuthStore.getState().sessionEpoch === requestEpoch) {
      ctx.setState((prev) => ({
        ...prev,
        isCancelling: false,
        actionError: getApiErrorMessage(error, API_ERROR_MESSAGES.GENERIC),
      }));
    }
  } finally {
    ctx.isBusyRef.current = false;
  }
}
