import { ApiError } from '@/shared/api';
import { EMAIL_VERIFICATION_RESEND_COOLDOWN_MS, useAuthStore } from '@/shared/session';
import { showToast } from '@/shared/ui/toast';
import {
  confirmEmailChange,
  type PendingEmailChange,
  requestEmailChange,
} from '../api/profile-api';
import { SECURITY_TEXTS } from '../config/security';
import { PROFILE_TOAST_KEYS } from '../config/texts';
import {
  EMAIL_CHANGE_STAGE,
  type EmailChangeConfirmContext,
  type EmailChangeState,
  INITIAL_EMAIL_CHANGE_STATE,
} from './email-change-requests';
import { EMAIL_CONFIRM_FAILURE, emailOtpSchema, readConfirmFailure } from './verification-helpers';

export function buildEmailConfirmState(
  email: string,
  pending: PendingEmailChange | null,
): EmailChangeState {
  return {
    ...INITIAL_EMAIL_CHANGE_STATE,
    isOpen: true,
    stage: EMAIL_CHANGE_STAGE.CONFIRM_NEW,
    targetEmail: pending?.targetEmail ?? email,
    cooldownUntilMs: Date.now() + EMAIL_VERIFICATION_RESEND_COOLDOWN_MS,
  };
}

function applyNewEmailConfirmError(ctx: EmailChangeConfirmContext, error: unknown): void {
  const failure = readConfirmFailure(error);
  const shouldReset =
    failure.kind === EMAIL_CONFIRM_FAILURE.WRONG_CODE ||
    failure.kind === EMAIL_CONFIRM_FAILURE.LOCKED ||
    failure.kind === EMAIL_CONFIRM_FAILURE.EXPIRED;
  if (shouldReset) {
    ctx.inputRef.current?.focus();
  }
  ctx.setState((prev) => ({
    ...prev,
    code: shouldReset ? '' : prev.code,
    isWrong: failure.kind === EMAIL_CONFIRM_FAILURE.WRONG_CODE,
    confirmFailure: failure,
    isSubmitting: false,
  }));
}

export async function runConfirmNewEmailOtp(ctx: EmailChangeConfirmContext): Promise<void> {
  if (ctx.isBusyRef.current || !emailOtpSchema.safeParse(ctx.code).success) {
    return;
  }
  const requestEpoch = useAuthStore.getState().sessionEpoch;
  ctx.isBusyRef.current = true;
  ctx.setState((prev) => ({
    ...prev,
    isSubmitting: true,
    confirmFailure: null,
    isWrong: false,
    actionError: null,
  }));
  try {
    const updated = await confirmEmailChange(ctx.code);
    if (useAuthStore.getState().sessionEpoch !== requestEpoch) {
      return;
    }
    ctx.onProfileUpdated(updated);
    ctx.setState(() => INITIAL_EMAIL_CHANGE_STATE);
    showToast({
      key: PROFILE_TOAST_KEYS.EMAIL_CHANGE,
      variant: 'success',
      title: SECURITY_TEXTS.EMAIL_CHANGED_TOAST_TITLE,
      text: SECURITY_TEXTS.EMAIL_CHANGED_TOAST_TEXT,
    });
  } catch (error) {
    if (useAuthStore.getState().sessionEpoch === requestEpoch) {
      applyNewEmailConfirmError(ctx, error);
    }
  } finally {
    ctx.isBusyRef.current = false;
  }
}

export async function runStartEmailChange(params: {
  hasPassword: boolean;
  newEmail: string;
  currentPassword?: string;
  sendReauthCode: (email: string) => Promise<string | null>;
  setState: (updater: (prev: EmailChangeState) => EmailChangeState) => void;
  onPendingUpdated: (next: PendingEmailChange | null) => void;
}): Promise<void> {
  const requestEpoch = useAuthStore.getState().sessionEpoch;
  if (!params.hasPassword) {
    const sendError = await params.sendReauthCode(params.newEmail);
    if (useAuthStore.getState().sessionEpoch !== requestEpoch) {
      return;
    }
    if (sendError !== null) {
      throw new ApiError(400, sendError);
    }
    params.setState((prev) => ({
      ...prev,
      targetEmail: params.newEmail,
      stage: EMAIL_CHANGE_STAGE.REAUTH,
    }));
    return;
  }
  const result = await requestEmailChange({
    newEmail: params.newEmail,
    currentPassword: params.currentPassword,
  });
  if (useAuthStore.getState().sessionEpoch === requestEpoch) {
    params.onPendingUpdated(result.pendingEmailChange);
    params.setState(() => buildEmailConfirmState(params.newEmail, result.pendingEmailChange));
  }
}

export async function runOAuthReauthEmailChange(params: {
  targetEmail: string;
  setState: (updater: (prev: EmailChangeState) => EmailChangeState) => void;
  onPendingUpdated: (next: PendingEmailChange | null) => void;
}): Promise<void> {
  const epoch = useAuthStore.getState().sessionEpoch;
  const result = await requestEmailChange({ newEmail: params.targetEmail });
  if (useAuthStore.getState().sessionEpoch === epoch) {
    params.onPendingUpdated(result.pendingEmailChange);
    params.setState(() => buildEmailConfirmState(params.targetEmail, result.pendingEmailChange));
  }
}
