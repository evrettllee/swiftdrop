import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router';
import { showToast } from '@/shared/ui/toast';
import {
  OAUTH_PROVIDER_VALUES,
  type OAuthProvider,
  type ProfileResponse,
} from '../api/profile-api';
import {
  OAUTH_QUERY_PARAMS,
  PROFILE_OAUTH_ERROR_MESSAGES,
  SIGN_IN_METHODS_TEXTS,
} from '../config/sign-in-methods';

function isOAuthProvider(value: string | null): value is OAuthProvider {
  return value !== null && (OAUTH_PROVIDER_VALUES as readonly string[]).includes(value);
}

export function useOAuthReturnToast(profile: ProfileResponse | null) {
  const [searchParams, setSearchParams] = useSearchParams();
  const handledReturnRef = useRef<string | null>(null);

  useEffect(() => {
    const linked = searchParams.get(OAUTH_QUERY_PARAMS.LINKED);
    const errorCode = searchParams.get(OAUTH_QUERY_PARAMS.ERROR);
    if ((linked === null && errorCode === null) || profile === null) return;

    const key = `${linked ?? ''}:${errorCode ?? ''}`;
    if (handledReturnRef.current === key) return;
    handledReturnRef.current = key;

    if (isOAuthProvider(linked) && profile.oauthProviders.includes(linked)) {
      showToast({
        key: `oauth-linked-${linked}`,
        variant: 'success',
        title: SIGN_IN_METHODS_TEXTS.LINKED_TOAST_TITLE,
        text: SIGN_IN_METHODS_TEXTS.LINKED_TOAST_TEXT(linked),
      });
    } else if (errorCode !== null) {
      const message = Object.hasOwn(PROFILE_OAUTH_ERROR_MESSAGES, errorCode)
        ? PROFILE_OAUTH_ERROR_MESSAGES[errorCode]
        : SIGN_IN_METHODS_TEXTS.GENERIC_ERROR;
      showToast({
        key: `oauth-link-error-${errorCode}`,
        variant: 'error',
        title: SIGN_IN_METHODS_TEXTS.LINK_ERROR_TOAST_TITLE,
        text: message,
      });
    }

    const next = new URLSearchParams(searchParams);
    next.delete(OAUTH_QUERY_PARAMS.LINKED);
    next.delete(OAUTH_QUERY_PARAMS.ERROR);
    setSearchParams(next, { replace: true });
  }, [profile, searchParams, setSearchParams]);
}
