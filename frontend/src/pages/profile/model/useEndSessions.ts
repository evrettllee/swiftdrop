import { useCallback, useState } from 'react';
import { useAuthStore, useOnSessionChange } from '@/shared/session';
import { showToast } from '@/shared/ui/toast';
import { endOtherSessions, REAUTH_OPERATION } from '../api/profile-api';
import { SECURITY_TEXTS } from '../config/security';
import { PROFILE_TOAST_KEYS } from '../config/texts';
import { useReauthFlow } from './useReauthFlow';

function showSessionsEndedToast(): void {
  showToast({
    key: PROFILE_TOAST_KEYS.SESSIONS,
    variant: 'success',
    title: SECURITY_TEXTS.SESSIONS_ENDED_TOAST_TITLE,
    text: SECURITY_TEXTS.SESSIONS_ENDED_TOAST_TEXT,
  });
}

export function useEndSessions() {
  const [isOpen, setIsOpen] = useState(false);
  const reauth = useReauthFlow(REAUTH_OPERATION.END_SESSIONS);

  useOnSessionChange(() => setIsOpen(false));

  const openDialog = useCallback(() => {
    reauth.reset();
    setIsOpen(true);
  }, [reauth]);

  const closeDialog = useCallback(() => {
    setIsOpen(false);
    reauth.reset();
  }, [reauth]);

  async function runEndSessions(currentPassword?: string): Promise<void> {
    const requestEpoch = useAuthStore.getState().sessionEpoch;
    await endOtherSessions(currentPassword);
    if (useAuthStore.getState().sessionEpoch !== requestEpoch) {
      return;
    }
    setIsOpen(false);
    reauth.reset();
    showSessionsEndedToast();
  }

  return {
    isOpen,
    reauth,
    openDialog,
    closeDialog,
    confirmWithPassword: (currentPassword: string) => runEndSessions(currentPassword),
    confirmWithReauthOtp: () => reauth.confirmCode(() => runEndSessions()),
  };
}
