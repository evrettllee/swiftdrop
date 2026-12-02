import { useEffect, useRef, useState } from 'react';
import { useAuthStore, useOnSessionChange } from '@/shared/session';
import { showToast } from '@/shared/ui/toast';
import {
  EMAIL_OTP_LENGTH,
  EMAIL_VERIFICATION_TEXTS,
  EMAIL_VERIFICATION_TOAST_KEY,
} from '../config/verification';
import { useOtpResend } from './useOtpResend';
import { useOtpSubmit } from './useOtpSubmit';

function notifyVerified(): void {
  showToast({
    key: EMAIL_VERIFICATION_TOAST_KEY,
    variant: 'success',
    title: EMAIL_VERIFICATION_TEXTS.VERIFIED_TOAST_TITLE,
    text: EMAIL_VERIFICATION_TEXTS.VERIFIED_TOAST_TEXT,
  });
}

function buildActions(
  code: string,
  setCode: (next: string) => void,
  setDialogOpen: (open: boolean) => void,
  submit: ReturnType<typeof useOtpSubmit>,
  resend: ReturnType<typeof useOtpResend>,
) {
  function clearErrors(): void {
    submit.setConfirmFailure(null);
    submit.setIsWrong(false);
    resend.clearResendError();
  }

  return {
    openDialog: () => {
      clearErrors();
      setDialogOpen(true);
    },
    closeDialog: () => {
      setDialogOpen(false);
      setCode('');
      clearErrors();
    },
    changeCode: (next: string) => {
      if (next !== code) {
        setCode(next);
        submit.setIsWrong(false);
      }
    },
    submitCode: submit.submitCode,
    resendCode: async () => {
      await resend.resendCode();
      submit.setConfirmFailure(null);
      submit.setIsWrong(false);
    },
  };
}

export function useEmailVerification() {
  const markEmailVerified = useAuthStore((state) => state.markEmailVerified);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [code, setCode] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useOnSessionChange(() => {
    setIsDialogOpen(false);
    setCode('');
  });
  useEffect(() => {
    if (isDialogOpen) {
      inputRef.current?.focus();
    }
  }, [isDialogOpen]);

  function onVerified(): void {
    markEmailVerified();
    setCode('');
    setIsDialogOpen(false);
    notifyVerified();
  }

  const resend = useOtpResend({
    onResent: () => {
      setCode('');
      inputRef.current?.focus();
    },
    onAlreadyVerified: onVerified,
  });

  const submit = useOtpSubmit({
    code,
    inputRef,
    onVerified,
    onResetCode: () => setCode(''),
    onBeforeSubmit: resend.clearResendError,
  });

  return {
    isDialogOpen,
    code,
    isComplete: code.length === EMAIL_OTP_LENGTH,
    confirmFailure: submit.confirmFailure,
    isWrong: submit.isWrong,
    resendError: resend.resendError,
    isSubmitting: submit.isSubmitting,
    isResending: resend.isResending,
    cooldownSeconds: resend.cooldownSeconds,
    inputRef,
    ...buildActions(code, setCode, setIsDialogOpen, submit, resend),
  };
}
