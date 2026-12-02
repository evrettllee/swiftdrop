import { useCallback, useEffect, useState } from 'react';
import { API_ERROR_MESSAGES, getApiErrorMessage } from '@/shared/api';
import { useAuthStore } from '@/shared/session';
import { getProfile, type ProfileResponse, toAuthUser } from '../api/profile-api';

export const PROFILE_LOAD_STATUS = {
  LOADING: 'loading',
  READY: 'ready',
  ERROR: 'error',
} as const;

export type ProfileLoadStatus = (typeof PROFILE_LOAD_STATUS)[keyof typeof PROFILE_LOAD_STATUS];

type ProfileFetchState = {
  epoch: number;
  status: ProfileLoadStatus;
  profile: ProfileResponse | null;
  errorMessage: string | null;
};

async function fetchProfileForUser(params: {
  expectedUserId: number;
  expectedEpoch: number;
  signal: AbortSignal;
  syncUser: (user: ReturnType<typeof toAuthUser>, expectedEpoch?: number) => void;
  setFetchState: (state: ProfileFetchState) => void;
}): Promise<void> {
  try {
    const data = await getProfile({ signal: params.signal });
    if (
      params.signal.aborted ||
      useAuthStore.getState().sessionEpoch !== params.expectedEpoch ||
      data.userId !== params.expectedUserId
    ) {
      return;
    }
    params.setFetchState({
      epoch: params.expectedEpoch,
      status: PROFILE_LOAD_STATUS.READY,
      profile: data,
      errorMessage: null,
    });
    params.syncUser(toAuthUser(data), params.expectedEpoch);
  } catch (error) {
    if (!params.signal.aborted && useAuthStore.getState().sessionEpoch === params.expectedEpoch) {
      params.setFetchState({
        epoch: params.expectedEpoch,
        status: PROFILE_LOAD_STATUS.ERROR,
        profile: null,
        errorMessage: getApiErrorMessage(error, API_ERROR_MESSAGES.GENERIC),
      });
    }
  }
}

function useProfileFetchEffect(
  activeUserId: number | null,
  sessionEpoch: number,
  reloadToken: number,
  syncUser: (user: ReturnType<typeof toAuthUser>, expectedEpoch?: number) => void,
  setFetchState: (state: ProfileFetchState) => void,
): void {
  useEffect(() => {
    if (activeUserId === null) {
      return undefined;
    }
    const controller = new AbortController();
    void fetchProfileForUser({
      expectedUserId: activeUserId,
      expectedEpoch: sessionEpoch,
      signal: controller.signal,
      syncUser,
      setFetchState,
    });
    return () => controller.abort();
  }, [activeUserId, sessionEpoch, reloadToken, syncUser, setFetchState]);
}

function deriveVisibleProfileState(
  fetchState: ProfileFetchState,
  authUser: ReturnType<typeof useAuthStore.getState>['user'],
  sessionEpoch: number,
) {
  const isCurrentEpoch = authUser !== null && fetchState.epoch === sessionEpoch;
  const currentProfile =
    isCurrentEpoch && fetchState.profile !== null && fetchState.profile.userId === authUser.userId
      ? {
          ...fetchState.profile,
          emailVerified:
            fetchState.profile.emailVerified ||
            (authUser.email === fetchState.profile.email && authUser.emailVerified),
        }
      : null;

  return {
    status: isCurrentEpoch ? fetchState.status : PROFILE_LOAD_STATUS.LOADING,
    profile: currentProfile,
    errorMessage: isCurrentEpoch ? fetchState.errorMessage : null,
  };
}

export function useProfileData() {
  const authUser = useAuthStore((state) => state.user);
  const sessionEpoch = useAuthStore((state) => state.sessionEpoch);
  const activeUserId = authUser?.userId ?? null;
  const syncUser = useAuthStore((state) => state.syncUser);
  const [fetchState, setFetchState] = useState<ProfileFetchState>(() => ({
    epoch: sessionEpoch,
    status: PROFILE_LOAD_STATUS.LOADING,
    profile: null,
    errorMessage: null,
  }));
  const [reloadToken, setReloadToken] = useState(0);

  useProfileFetchEffect(activeUserId, sessionEpoch, reloadToken, syncUser, setFetchState);

  const reload = useCallback(() => {
    setFetchState((prev) => ({
      ...prev,
      epoch: sessionEpoch,
      status: PROFILE_LOAD_STATUS.LOADING,
      errorMessage: null,
    }));
    setReloadToken((n) => n + 1);
  }, [sessionEpoch]);

  const applyProfile = useCallback(
    (next: ProfileResponse) => {
      if (
        activeUserId !== null &&
        next.userId === activeUserId &&
        useAuthStore.getState().sessionEpoch === sessionEpoch
      ) {
        setFetchState({
          epoch: sessionEpoch,
          status: PROFILE_LOAD_STATUS.READY,
          profile: next,
          errorMessage: null,
        });
        syncUser(toAuthUser(next), sessionEpoch);
      }
    },
    [activeUserId, sessionEpoch, syncUser],
  );

  return { ...deriveVisibleProfileState(fetchState, authUser, sessionEpoch), reload, applyProfile };
}
