import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { getApiErrorCode, getApiErrorMessage, OAUTH_LINK_ERROR_CODES } from '@/shared/api';
import { APP_ROUTES } from '@/shared/routes';
import { cancelOAuthLink, type PendingOAuthLink } from '../api/oauth-link-api';
import { AUTH_LINK_ERROR_MESSAGES, AUTH_LINK_TEXTS } from '../config/auth-link-texts';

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

export function useOtpCooldown() {
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const id = window.setInterval(() => setCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearInterval(id);
  }, [cooldown]);
  return [cooldown, setCooldown] as const;
}

export function useOAuthLinkRunner({
  setPending,
  setTerminalError,
}: {
  setPending: (next: PendingOAuthLink | null) => void;
  setTerminalError: (next: string | null) => void;
}) {
  const navigate = useNavigate();
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);

  const handleFailure = useCallback(
    (error: unknown) => {
      const code = getApiErrorCode(error);
      const message = mapOAuthLinkError(error);
      if (code !== null && TERMINAL_CODES.has(code)) {
        setTerminalError(message);
        setPending(null);
        return;
      }
      setActionError(message);
    },
    [setPending, setTerminalError],
  );

  const runSubmit = async (work: () => Promise<void>) => {
    if (isSubmitting) return;
    setActionError(null);
    setIsSubmitting(true);
    try {
      await work();
    } catch (error) {
      handleFailure(error);
    } finally {
      setIsSubmitting(false);
    }
  };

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

  return { actionError, setActionError, isSubmitting, isCancelling, runSubmit, cancelAndReturn };
}
