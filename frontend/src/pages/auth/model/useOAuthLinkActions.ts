import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { getApiErrorCode, getApiErrorMessage, OAUTH_LINK_ERROR_CODES } from '@/shared/api';
import { APP_ROUTES } from '@/shared/routes';
import { cancelOAuthLink, type PendingOAuthLink } from '../api/oauth-link-api';
import {
  AUTH_LINK_ERROR_MESSAGES,
  AUTH_LINK_TEXTS,
  OTP_COOLDOWN_TICK_MS,
} from '../config/auth-link-texts';

const TERMINAL_CODES = new Set<string>([
  OAUTH_LINK_ERROR_CODES.PENDING_NOT_FOUND,
  OAUTH_LINK_ERROR_CODES.PENDING_EXPIRED,
  OAUTH_LINK_ERROR_CODES.TOO_MANY_ATTEMPTS,
  OAUTH_LINK_ERROR_CODES.PROVIDER_CONFLICT,
  OAUTH_LINK_ERROR_CODES.ALREADY_LINKED,
  OAUTH_LINK_ERROR_CODES.INELIGIBLE_ROLE,
]);

export function mapOAuthLinkError(error: unknown): string {
  const code = getApiErrorCode(error);
  if (code !== null && Object.hasOwn(AUTH_LINK_ERROR_MESSAGES, code)) {
    return AUTH_LINK_ERROR_MESSAGES[code];
  }
  return getApiErrorMessage(error, AUTH_LINK_TEXTS.GENERIC_ERROR);
}

export function computeCooldownSeconds(target: Date | null, now = Date.now()): number {
  return target === null
    ? 0
    : Math.max(0, Math.ceil((target.getTime() - now) / OTP_COOLDOWN_TICK_MS));
}

export function useResendCooldown(resendAvailableAt: Date | null): number {
  const [secondsLeft, setSecondsLeft] = useState(() => computeCooldownSeconds(resendAvailableAt));

  useEffect(() => {
    const update = () => setSecondsLeft(computeCooldownSeconds(resendAvailableAt));
    update();
    if (resendAvailableAt === null || computeCooldownSeconds(resendAvailableAt) <= 0) {
      return undefined;
    }
    const intervalId = window.setInterval(() => {
      const next = computeCooldownSeconds(resendAvailableAt);
      setSecondsLeft(next);
      if (next <= 0) window.clearInterval(intervalId);
    }, OTP_COOLDOWN_TICK_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') update();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', update);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', update);
    };
  }, [resendAvailableAt]);

  return secondsLeft;
}

function useCancelAction() {
  const navigate = useNavigate();
  const [isCancelling, setIsCancelling] = useState(false);

  const cancelAndReturn = async () => {
    if (isCancelling) return;
    setIsCancelling(true);
    try {
      await cancelOAuthLink();
    } catch {
      void 0;
    } finally {
      setIsCancelling(false);
      void navigate(APP_ROUTES.AUTH, { replace: true });
    }
  };

  return { isCancelling, cancelAndReturn };
}

export function useOAuthLinkRunner({
  setPending,
  setTerminalError,
}: {
  setPending: (next: PendingOAuthLink | null) => void;
  setTerminalError: (next: string | null) => void;
}) {
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const { isCancelling, cancelAndReturn } = useCancelAction();

  const handleFailure = useCallback(
    (error: unknown, onRecoverableError?: (error: unknown) => void) => {
      const code = getApiErrorCode(error);
      const message = mapOAuthLinkError(error);
      if (code !== null && TERMINAL_CODES.has(code)) {
        setTerminalError(message);
        setPending(null);
        return;
      }
      setActionError(message);
      onRecoverableError?.(error);
    },
    [setPending, setTerminalError],
  );

  const runSubmit = async (
    work: () => Promise<void>,
    onRecoverableError?: (error: unknown) => void,
  ) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setActionError(null);
    setIsSubmitting(true);
    try {
      await work();
    } catch (error) {
      handleFailure(error, onRecoverableError);
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return { actionError, setActionError, isSubmitting, isCancelling, runSubmit, cancelAndReturn };
}
