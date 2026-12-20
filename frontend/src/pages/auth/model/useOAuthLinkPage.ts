import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '@/shared/session';
import {
  confirmOAuthLinkConsent,
  confirmOAuthLinkOtp,
  getPendingOAuthLink,
  type PendingOAuthLink,
  requestOAuthLinkOtp,
} from '../api/oauth-link-api';
import { OTP_CODE_LENGTH, OTP_RESEND_COOLDOWN_SECONDS } from '../config/auth-link-texts';
import { mapOAuthLinkError, useOAuthLinkRunner, useOtpCooldown } from './useOAuthLinkActions';

function usePendingOAuthLinkLoader() {
  const [pending, setPending] = useState<PendingOAuthLink | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [terminalError, setTerminalError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getPendingOAuthLink({ signal: controller.signal })
      .then((data) => {
        setPending(data);
        setIsLoading(false);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setTerminalError(mapOAuthLinkError(error));
        setIsLoading(false);
      });
    return () => controller.abort();
  }, []);

  return { pending, setPending, isLoading, terminalError, setTerminalError };
}

export function useOAuthLinkPage() {
  const adoptAuthenticatedUser = useAuthStore((state) => state.adoptAuthenticatedUser);
  const { pending, setPending, isLoading, terminalError, setTerminalError } =
    usePendingOAuthLinkLoader();
  const { actionError, setActionError, isSubmitting, isCancelling, runSubmit, cancelAndReturn } =
    useOAuthLinkRunner({ setPending, setTerminalError });
  const [hasSentOtp, setHasSentOtp] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [cooldown, setCooldown] = useOtpCooldown();
  const otpRef = useRef<HTMLInputElement>(null);

  const sendOtp = () =>
    cooldown > 0
      ? Promise.resolve()
      : runSubmit(async () => {
          await requestOAuthLinkOtp();
          setHasSentOtp(true);
          setCooldown(OTP_RESEND_COOLDOWN_SECONDS);
        });

  const submitOtp = () =>
    otpCode.length !== OTP_CODE_LENGTH
      ? Promise.resolve()
      : runSubmit(async () => adoptAuthenticatedUser(await confirmOAuthLinkOtp(otpCode)));

  return {
    pending,
    isLoading,
    terminalError,
    actionError,
    isSubmitting,
    isCancelling,
    hasSentOtp,
    otpCode,
    cooldown,
    otpRef,
    changeOtpCode: (next: string) => {
      setActionError(null);
      setOtpCode(next);
    },
    submitConsent: () =>
      runSubmit(async () => adoptAuthenticatedUser(await confirmOAuthLinkConsent())),
    sendOtp,
    submitOtp,
    cancelAndReturn,
  };
}
