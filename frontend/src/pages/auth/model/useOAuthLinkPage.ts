import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '@/shared/session';
import {
  confirmOAuthLinkOtp,
  getPendingOAuthLink,
  type OAuthLinkOtpResponse,
  type PendingOAuthLink,
  requestOAuthLinkOtp,
} from '../api/oauth-link-api';
import { OTP_CODE_LENGTH } from '../config/auth-link-texts';
import { mapOAuthLinkError, useOAuthLinkRunner, useResendCooldown } from './useOAuthLinkActions';

function mergeSentOtpState(
  pending: PendingOAuthLink,
  result: OAuthLinkOtpResponse,
): PendingOAuthLink {
  return {
    ...pending,
    expiresAt: result.expiresAt,
    otpSent: true,
    otpSentAt: result.otpSentAt,
    resendAvailableAt: result.resendAvailableAt,
    otpDeliveryFailed: false,
  };
}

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

async function refreshPendingIfCurrent(
  seq: number,
  seqRef: { current: number },
  setPending: (next: PendingOAuthLink) => void,
): Promise<void> {
  try {
    const latest = await getPendingOAuthLink();
    if (seqRef.current === seq) setPending(latest);
  } catch {
    void 0;
  }
}

function useResendHandler(params: {
  pending: PendingOAuthLink | null;
  cooldown: number;
  setPending: (next: PendingOAuthLink) => void;
  setOtpCode: (next: string) => void;
  otpRef: { current: HTMLInputElement | null };
  runSubmit: (work: () => Promise<void>, onError?: () => void) => Promise<void>;
}) {
  const [isResending, setIsResending] = useState(false);
  const seqRef = useRef(0);
  const sendOtp = async () => {
    const current = params.pending;
    if (params.cooldown > 0 || !current) return;
    const seq = ++seqRef.current;
    setIsResending(true);
    try {
      await params.runSubmit(
        async () => {
          const result = await requestOAuthLinkOtp();
          if (seqRef.current !== seq) return;
          params.setOtpCode('');
          params.setPending(mergeSentOtpState(current, result));
          params.otpRef.current?.focus();
        },
        () => void refreshPendingIfCurrent(seq, seqRef, params.setPending),
      );
    } finally {
      setIsResending(false);
    }
  };
  return { isResending, sendOtp };
}

export function useOAuthLinkPage() {
  const adoptUser = useAuthStore((state) => state.adoptAuthenticatedUser);
  const loader = usePendingOAuthLinkLoader();
  const runner = useOAuthLinkRunner({
    setPending: loader.setPending,
    setTerminalError: loader.setTerminalError,
  });
  const [otpCode, setOtpCode] = useState('');
  const otpRef = useRef<HTMLInputElement>(null);
  const cooldown = useResendCooldown(loader.pending?.resendAvailableAt ?? null);
  const resend = useResendHandler({
    pending: loader.pending,
    cooldown,
    setPending: loader.setPending,
    setOtpCode,
    otpRef,
    runSubmit: runner.runSubmit,
  });
  const submitOtp = () =>
    otpCode.length !== OTP_CODE_LENGTH
      ? Promise.resolve()
      : runner.runSubmit(
          async () => adoptUser(await confirmOAuthLinkOtp(otpCode)),
          () => otpRef.current?.focus(),
        );
  return {
    ...loader,
    ...runner,
    ...resend,
    otpCode,
    cooldown,
    otpRef,
    changeOtpCode: (next: string) => {
      runner.setActionError(null);
      setOtpCode(next);
    },
    submitOtp,
  };
}
