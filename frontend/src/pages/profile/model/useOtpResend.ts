import { useRef, useState } from 'react';
import { resendEmailVerification, useAuthStore } from '@/shared/session';
import { showToast } from '@/shared/ui/toast';
import { EMAIL_VERIFICATION_TEXTS, EMAIL_VERIFICATION_TOAST_KEY } from '../config/verification';
import { useCooldownSeconds } from './useCooldownSeconds';
import { readResendFailure } from './verification-helpers';

type UseOtpResendOptions = {
  onResent: () => void;
  onAlreadyVerified: () => void;
};

export function useOtpResend({ onResent, onAlreadyVerified }: UseOtpResendOptions) {
  const cooldownUntilMs = useAuthStore((state) => state.verificationCooldownUntilMs);
  const startCooldown = useAuthStore((state) => state.startVerificationCooldown);
  const [resendError, setResendError] = useState<string | null>(null);
  const [isResending, setIsResending] = useState(false);
  const isBusy = useRef(false);
  const cooldownSeconds = useCooldownSeconds(cooldownUntilMs);

  async function resendCode(): Promise<void> {
    if (isBusy.current || cooldownSeconds > 0) {
      return;
    }

    isBusy.current = true;
    setIsResending(true);
    setResendError(null);

    try {
      await resendEmailVerification();
      startCooldown();
      onResent();
      showToast({
        key: EMAIL_VERIFICATION_TOAST_KEY,
        variant: 'info',
        title: EMAIL_VERIFICATION_TEXTS.RESENT_TOAST_TITLE,
        text: EMAIL_VERIFICATION_TEXTS.RESENT_TOAST_TEXT,
      });
    } catch (error) {
      const failure = readResendFailure(error);
      if (failure.isAlreadyVerified) {
        onAlreadyVerified();
        return;
      }
      if (failure.isCooldownActive) {
        startCooldown();
      }
      setResendError(failure.message);
    } finally {
      isBusy.current = false;
      setIsResending(false);
    }
  }

  return {
    cooldownSeconds,
    resendError,
    isResending,
    clearResendError: () => setResendError(null),
    resendCode,
  };
}
