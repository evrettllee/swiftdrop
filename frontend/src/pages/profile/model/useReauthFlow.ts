import { useCallback, useEffect, useRef, useState } from 'react';
import { useOnSessionChange } from '@/shared/session';
import type { ReauthOperation, ReauthRequestInput } from '../api/profile-api';
import { EMAIL_OTP_LENGTH } from '../config/verification';
import {
  INITIAL_REAUTH_STATE,
  runReauthConfirm,
  runReauthResend,
  runReauthSend,
} from './reauth-requests';
import { useCooldownSeconds } from './useCooldownSeconds';

export function useReauthFlow(operation: ReauthOperation) {
  const [state, setState] = useState(INITIAL_REAUTH_STATE);
  const targetEmailRef = useRef<string | undefined>(undefined);
  const inputRef = useRef<HTMLInputElement>(null);
  const isBusyRef = useRef(false);
  const cooldownSeconds = useCooldownSeconds(state.cooldownUntilMs);

  const reset = useCallback(() => {
    isBusyRef.current = false;
    targetEmailRef.current = undefined;
    setState(INITIAL_REAUTH_STATE);
  }, []);

  useOnSessionChange(reset);
  useEffect(() => {
    if (state.hasSentCode) {
      inputRef.current?.focus();
    }
  }, [state.hasSentCode]);

  const ctxFor = (targetEmail?: string) => {
    const resolved = targetEmail ?? targetEmailRef.current;
    return {
      isBusyRef,
      inputRef,
      payload: (resolved === undefined
        ? { operation }
        : { operation, targetEmail: resolved }) as ReauthRequestInput,
      code: state.code,
      cooldownSeconds,
      setState,
    };
  };

  return {
    ...state,
    isComplete: state.code.length === EMAIL_OTP_LENGTH,
    cooldownSeconds,
    inputRef,
    reset,
    changeCode: (next: string) =>
      setState((prev) => (next === prev.code ? prev : { ...prev, code: next, isWrong: false })),
    sendCode: (targetEmail?: string) => {
      targetEmailRef.current = targetEmail;
      return runReauthSend(ctxFor(targetEmail));
    },
    resendCode: () => runReauthResend(ctxFor()),
    confirmCode: (onConfirmed?: () => Promise<void> | void) =>
      runReauthConfirm(ctxFor(), onConfirmed),
  };
}
