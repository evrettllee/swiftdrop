import { useState } from 'react';
import { getApiErrorCode, getApiErrorMessage } from '@/shared/api';
import { useOnSessionChange } from '@/shared/session';
import { showToast } from '@/shared/ui/toast';
import {
  type OAuthProvider,
  type ProfileResponse,
  REAUTH_OPERATION,
  startProfileOAuthLink,
  unlinkProfileOAuth,
} from '../api/profile-api';
import { PROFILE_OAUTH_ERROR_MESSAGES, SIGN_IN_METHODS_TEXTS } from '../config/sign-in-methods';
import { useOAuthReturnToast } from './useOAuthReturnToast';
import { useReauthFlow } from './useReauthFlow';

export const SIGN_IN_METHOD_ACTION = {
  CONNECT: 'connect',
  DISCONNECT: 'disconnect',
} as const;

export type SignInMethodAction = (typeof SIGN_IN_METHOD_ACTION)[keyof typeof SIGN_IN_METHOD_ACTION];

type ActiveAction = { mode: SignInMethodAction; provider: OAuthProvider };

function mapProfileOAuthError(error: unknown): string {
  const code = getApiErrorCode(error);
  if (code !== null && Object.hasOwn(PROFILE_OAUTH_ERROR_MESSAGES, code)) {
    return PROFILE_OAUTH_ERROR_MESSAGES[code];
  }
  return getApiErrorMessage(error, SIGN_IN_METHODS_TEXTS.GENERIC_ERROR);
}

async function executeSignInMethodAction(params: {
  action: ActiveAction;
  onProfileUpdated: (next: ProfileResponse) => void;
  navigateToRedirect: (url: string) => void;
  closeDialog: () => void;
}) {
  if (params.action.mode === SIGN_IN_METHOD_ACTION.CONNECT) {
    const redirectUrl = await startProfileOAuthLink(params.action.provider);
    params.closeDialog();
    params.navigateToRedirect(redirectUrl);
    return;
  }
  const updated = await unlinkProfileOAuth(params.action.provider);
  params.onProfileUpdated(updated);
  showToast({
    key: `oauth-unlinked-${params.action.provider}`,
    variant: 'success',
    title: SIGN_IN_METHODS_TEXTS.UNLINKED_TOAST_TITLE,
    text: SIGN_IN_METHODS_TEXTS.UNLINKED_TOAST_TEXT(params.action.provider),
  });
  params.closeDialog();
}

type UseSignInMethodsFlowParams = {
  profile: ProfileResponse | null;
  onProfileUpdated: (next: ProfileResponse) => void;
  navigateToRedirect?: (url: string) => void;
};

export function useSignInMethodsFlow({
  profile,
  onProfileUpdated,
  navigateToRedirect = (url: string) => window.location.assign(url),
}: UseSignInMethodsFlowParams) {
  const [activeAction, setActiveAction] = useState<ActiveAction | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const reauth = useReauthFlow(
    activeAction?.mode === SIGN_IN_METHOD_ACTION.DISCONNECT
      ? REAUTH_OPERATION.UNLINK_OAUTH
      : REAUTH_OPERATION.LINK_OAUTH,
  );
  const closeDialog = () => {
    setActiveAction(null);
    setActionError(null);
    reauth.reset();
  };

  useOnSessionChange(closeDialog);
  useOAuthReturnToast(profile);

  const confirmWithReauthOtp = async () => {
    if (activeAction === null || !(await reauth.confirmCode())) return;
    setActionError(null);
    try {
      await executeSignInMethodAction({
        action: activeAction,
        onProfileUpdated,
        navigateToRedirect,
        closeDialog,
      });
    } catch (error) {
      setActionError(mapProfileOAuthError(error));
    }
  };

  const openAction = (mode: SignInMethodAction, provider: OAuthProvider) => {
    reauth.reset();
    setActionError(null);
    setActiveAction({ mode, provider });
  };

  return {
    activeAction,
    actionError,
    reauth,
    openConnect: (provider: OAuthProvider) => openAction(SIGN_IN_METHOD_ACTION.CONNECT, provider),
    openDisconnect: (provider: OAuthProvider) =>
      openAction(SIGN_IN_METHOD_ACTION.DISCONNECT, provider),
    closeDialog,
    confirmWithReauthOtp,
  };
}
