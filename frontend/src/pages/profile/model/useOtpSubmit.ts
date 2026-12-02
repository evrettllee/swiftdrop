import { type RefObject, useRef, useState } from 'react';
import { confirmEmailVerification } from '@/shared/session';
import {
  type ConfirmFailure,
  EMAIL_CONFIRM_FAILURE,
  emailOtpSchema,
  readConfirmFailure,
} from '../model/verification-helpers';

const RESETTABLE_FAILURES: ReadonlySet<string> = new Set([
  EMAIL_CONFIRM_FAILURE.WRONG_CODE,
  EMAIL_CONFIRM_FAILURE.LOCKED,
  EMAIL_CONFIRM_FAILURE.EXPIRED,
]);

type UseOtpSubmitOptions = {
  code: string;
  inputRef: RefObject<HTMLInputElement | null>;
  onVerified: () => void;
  onResetCode: () => void;
  onBeforeSubmit: () => void;
};

export function useOtpSubmit(options: UseOtpSubmitOptions) {
  const { code, inputRef, onVerified, onResetCode, onBeforeSubmit } = options;
  const [confirmFailure, setConfirmFailure] = useState<ConfirmFailure | null>(null);
  const [isWrong, setIsWrong] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isBusy = useRef(false);

  async function submitCode(): Promise<void> {
    if (isBusy.current || !emailOtpSchema.safeParse(code).success) {
      return;
    }

    isBusy.current = true;
    setIsSubmitting(true);
    setConfirmFailure(null);
    setIsWrong(false);
    onBeforeSubmit();

    try {
      await confirmEmailVerification(code);
      onVerified();
    } catch (error) {
      const failure = readConfirmFailure(error);
      if (failure.kind === EMAIL_CONFIRM_FAILURE.ALREADY_VERIFIED) {
        onVerified();
        return;
      }
      if (RESETTABLE_FAILURES.has(failure.kind)) {
        onResetCode();
        inputRef.current?.focus();
      }
      setIsWrong(failure.kind === EMAIL_CONFIRM_FAILURE.WRONG_CODE);
      setConfirmFailure(failure);
    } finally {
      isBusy.current = false;
      setIsSubmitting(false);
    }
  }

  return { confirmFailure, setConfirmFailure, isWrong, setIsWrong, isSubmitting, submitCode };
}
