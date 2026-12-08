import { useEffect, useRef, useState } from 'react';
import { useOnSessionChange } from '@/shared/session';
import {
  type PendingEmailChange,
  type ProfileResponse,
  REAUTH_OPERATION,
} from '../api/profile-api';
import { EMAIL_OTP_LENGTH } from '../config/verification';
import {
  runConfirmNewEmailOtp,
  runOAuthReauthEmailChange,
  runStartEmailChange,
} from './email-change-confirm';
import {
  EMAIL_CHANGE_STAGE,
  type EmailChangeState,
  INITIAL_EMAIL_CHANGE_STATE,
  runCancelPendingEmail,
  runResendNewEmailOtp,
} from './email-change-requests';
import { useCooldownSeconds } from './useCooldownSeconds';
import { useReauthFlow } from './useReauthFlow';

export { EMAIL_CHANGE_STAGE, type EmailChangeStage } from './email-change-requests';

type UseEmailChangeOptions = {
  profile: ProfileResponse | null;
  onProfileUpdated: (next: ProfileResponse) => void;
  onPendingUpdated: (next: PendingEmailChange | null) => void;
};

function openStageState(pending: PendingEmailChange | null | undefined): EmailChangeState {
  return {
    ...INITIAL_EMAIL_CHANGE_STATE,
    isOpen: true,
    targetEmail: pending ? pending.targetEmail : '',
    stage: pending ? EMAIL_CHANGE_STAGE.CONFIRM_NEW : EMAIL_CHANGE_STAGE.FORM,
  };
}

function useEmailChangeCore(
  onProfileUpdated: (next: ProfileResponse) => void,
  onPendingUpdated: (next: PendingEmailChange | null) => void,
) {
  const [state, setState] = useState(INITIAL_EMAIL_CHANGE_STATE);
  const inputRef = useRef<HTMLInputElement>(null);
  const isBusyRef = useRef(false);
  const reauth = useReauthFlow(REAUTH_OPERATION.CHANGE_EMAIL);
  const cooldownSeconds = useCooldownSeconds(state.cooldownUntilMs);

  useOnSessionChange(() => {
    isBusyRef.current = false;
    setState(INITIAL_EMAIL_CHANGE_STATE);
  });
  useEffect(() => {
    if (state.isOpen && state.stage === EMAIL_CHANGE_STAGE.CONFIRM_NEW) {
      inputRef.current?.focus();
    }
  }, [state.isOpen, state.stage]);

  const confirmCtx = {
    isBusyRef,
    inputRef,
    code: state.code,
    cooldownSeconds,
    setState,
    onProfileUpdated,
    onPendingUpdated,
  };

  return { state, setState, inputRef, isBusyRef, reauth, cooldownSeconds, confirmCtx };
}

export function useEmailChangeFlow({
  profile,
  onProfileUpdated,
  onPendingUpdated,
}: UseEmailChangeOptions) {
  const { state, setState, inputRef, isBusyRef, reauth, cooldownSeconds, confirmCtx } =
    useEmailChangeCore(onProfileUpdated, onPendingUpdated);
  const startOptions = { sendReauthCode: reauth.sendCode, setState, onPendingUpdated };

  return {
    ...state,
    isComplete: state.code.length === EMAIL_OTP_LENGTH,
    cooldownSeconds,
    inputRef,
    reauth,
    openDialog: () => {
      reauth.reset();
      setState(() => openStageState(profile?.pendingEmailChange));
    },
    closeDialog: () => {
      if (!isBusyRef.current) {
        setState(() => INITIAL_EMAIL_CHANGE_STATE);
        reauth.reset();
      }
    },
    startChange: (newEmail: string, currentPassword?: string) =>
      profile === null
        ? Promise.resolve()
        : runStartEmailChange({
            hasPassword: profile.hasPassword,
            newEmail,
            currentPassword,
            ...startOptions,
          }),
    backToEmailForm: () => {
      reauth.reset();
      setState((prev) => ({ ...prev, stage: EMAIL_CHANGE_STAGE.FORM }));
    },
    confirmOAuthReauthAndStart: () =>
      reauth.confirmCode(() =>
        runOAuthReauthEmailChange({ targetEmail: state.targetEmail, setState, onPendingUpdated }),
      ),
    changeCode: (next: string) =>
      setState((prev) => (next === prev.code ? prev : { ...prev, code: next, isWrong: false })),
    submitNewEmailOtp: () => runConfirmNewEmailOtp(confirmCtx),
    resendNewEmailOtp: () => runResendNewEmailOtp(confirmCtx),
    cancelPending: () => runCancelPendingEmail(confirmCtx),
  };
}
