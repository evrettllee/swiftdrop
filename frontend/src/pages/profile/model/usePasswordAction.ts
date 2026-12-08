import { useCallback, useState } from 'react';
import { useAuthStore, useOnSessionChange } from '@/shared/session';
import { showToast } from '@/shared/ui/toast';
import {
  changePassword,
  type ProfileResponse,
  REAUTH_OPERATION,
  setInitialPassword,
} from '../api/profile-api';
import { SECURITY_TEXTS } from '../config/security';
import { PROFILE_TOAST_KEYS } from '../config/texts';
import { useReauthFlow } from './useReauthFlow';

export const PASSWORD_DIALOG_STAGE = { REAUTH: 'reauth', FORM: 'form' } as const;
export type PasswordDialogStage =
  (typeof PASSWORD_DIALOG_STAGE)[keyof typeof PASSWORD_DIALOG_STAGE];

type UsePasswordActionOptions = {
  hasPassword: boolean;
  onProfileUpdated: (next: ProfileResponse) => void;
};

async function runPasswordSubmit(
  action: () => Promise<void>,
  onDone: () => void,
  title: string,
  text: string,
): Promise<void> {
  const requestEpoch = useAuthStore.getState().sessionEpoch;
  await action();
  if (useAuthStore.getState().sessionEpoch !== requestEpoch) {
    return;
  }
  onDone();
  showToast({ key: PROFILE_TOAST_KEYS.PASSWORD, variant: 'success', title, text });
}

export function usePasswordAction({ hasPassword, onProfileUpdated }: UsePasswordActionOptions) {
  const [isOpen, setIsOpen] = useState(false);
  const [stage, setStage] = useState<PasswordDialogStage>(PASSWORD_DIALOG_STAGE.FORM);
  const reauth = useReauthFlow(REAUTH_OPERATION.SET_PASSWORD);
  useOnSessionChange(() => setIsOpen(false));

  const openDialog = useCallback(() => {
    reauth.reset();
    setStage(hasPassword ? PASSWORD_DIALOG_STAGE.FORM : PASSWORD_DIALOG_STAGE.REAUTH);
    setIsOpen(true);
  }, [hasPassword, reauth]);

  const closeDialog = useCallback(() => {
    setIsOpen(false);
    reauth.reset();
  }, [reauth]);

  return {
    isOpen,
    stage,
    reauth,
    openDialog,
    closeDialog,
    confirmReauthOtp: () => reauth.confirmCode(() => setStage(PASSWORD_DIALOG_STAGE.FORM)),
    submitChange: (currentPassword: string, newPassword: string) =>
      runPasswordSubmit(
        async () => {
          await changePassword({ currentPassword, newPassword });
        },
        () => setIsOpen(false),
        SECURITY_TEXTS.PASSWORD_CHANGED_TOAST_TITLE,
        SECURITY_TEXTS.PASSWORD_CHANGED_TOAST_TEXT,
      ),
    submitInitial: (newPassword: string) =>
      runPasswordSubmit(
        async () => onProfileUpdated(await setInitialPassword(newPassword)),
        () => {
          setIsOpen(false);
          reauth.reset();
        },
        SECURITY_TEXTS.PASSWORD_CREATED_TOAST_TITLE,
        SECURITY_TEXTS.PASSWORD_CREATED_TOAST_TEXT,
      ),
  };
}
