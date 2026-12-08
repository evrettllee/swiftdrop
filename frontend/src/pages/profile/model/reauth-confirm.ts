import { API_ERROR_MESSAGES, getApiErrorMessage } from '@/shared/api';
import { useAuthStore } from '@/shared/session';
import { confirmReauth } from '../api/profile-api';
import type { ReauthRunnersContext, ReauthState } from './reauth-requests';
import { EMAIL_CONFIRM_FAILURE, emailOtpSchema, readConfirmFailure } from './verification-helpers';

const RESETTABLE_FAILURES: ReadonlySet<string> = new Set([
  EMAIL_CONFIRM_FAILURE.WRONG_CODE,
  EMAIL_CONFIRM_FAILURE.LOCKED,
  EMAIL_CONFIRM_FAILURE.EXPIRED,
]);

function applyReauthFailure(ctx: ReauthRunnersContext, error: unknown): void {
  const failure = readConfirmFailure(error);
  const shouldReset = RESETTABLE_FAILURES.has(failure.kind);
  if (shouldReset) {
    ctx.inputRef.current?.focus();
  }
  ctx.setState((prev: ReauthState) => ({
    ...prev,
    code: shouldReset ? '' : prev.code,
    isWrong: failure.kind === EMAIL_CONFIRM_FAILURE.WRONG_CODE,
    confirmFailure: failure,
    isConfirming: false,
  }));
}

async function finalizeConfirmedAction(
  ctx: ReauthRunnersContext,
  requestEpoch: number,
  onConfirmed?: () => Promise<void> | void,
): Promise<boolean> {
  ctx.isBusyRef.current = true;
  try {
    if (onConfirmed !== undefined) {
      await onConfirmed();
    }
    return useAuthStore.getState().sessionEpoch === requestEpoch;
  } catch (error) {
    if (useAuthStore.getState().sessionEpoch !== requestEpoch) {
      return false;
    }
    const msg = getApiErrorMessage(error, API_ERROR_MESSAGES.GENERIC);
    ctx.setState((prev) => ({ ...prev, requestError: msg }));
    return false;
  } finally {
    ctx.isBusyRef.current = false;
    if (useAuthStore.getState().sessionEpoch === requestEpoch) {
      ctx.setState((prev) => ({ ...prev, isConfirming: false }));
    }
  }
}

export async function runReauthConfirm(
  ctx: ReauthRunnersContext,
  onConfirmed?: () => Promise<void> | void,
): Promise<boolean> {
  if (ctx.isBusyRef.current || !emailOtpSchema.safeParse(ctx.code).success) {
    return false;
  }
  const requestEpoch = useAuthStore.getState().sessionEpoch;
  ctx.isBusyRef.current = true;
  ctx.setState((prev) => ({
    ...prev,
    isConfirming: true,
    confirmFailure: null,
    requestError: null,
    isWrong: false,
  }));
  try {
    await confirmReauth({ ...ctx.payload, code: ctx.code });
    if (useAuthStore.getState().sessionEpoch !== requestEpoch) {
      return false;
    }
  } catch (error) {
    if (useAuthStore.getState().sessionEpoch === requestEpoch) {
      applyReauthFailure(ctx, error);
    }
    return false;
  } finally {
    ctx.isBusyRef.current = false;
  }

  return finalizeConfirmedAction(ctx, requestEpoch, onConfirmed);
}
