import type { RefObject } from 'react';
import { API_ERROR_MESSAGES, ApiError, getApiErrorMessage } from '@/shared/api';
import { useAuthStore } from '@/shared/session';
import { showToast } from '@/shared/ui/toast';
import { deleteAvatar, type ProfileResponse, uploadAvatar } from '../api/profile-api';
import { AVATAR_TEXTS } from '../config/avatar';
import { PROFILE_TOAST_KEYS } from '../config/texts';
import type { AvatarDimensions } from './avatar-binary-dimensions';
import { type AvatarCropState, INITIAL_AVATAR_CROP } from './avatar-crop-math';
import { exportCroppedAvatarFile } from './avatar-export';

export type AvatarState = {
  selectedFile: File | null;
  previewUrl: string | null;
  imageSize: AvatarDimensions | null;
  crop: AvatarCropState;
  isPreparing: boolean;
  validationError: string | null;
  submitError: string | null;
  isUploading: boolean;
  isDeleteConfirmOpen: boolean;
  deleteError: string | null;
  isDeleting: boolean;
};

export const INITIAL_AVATAR_STATE: AvatarState = {
  selectedFile: null,
  previewUrl: null,
  imageSize: null,
  crop: INITIAL_AVATAR_CROP,
  isPreparing: false,
  validationError: null,
  submitError: null,
  isUploading: false,
  isDeleteConfirmOpen: false,
  deleteError: null,
  isDeleting: false,
};

export type AvatarRunParams = {
  isBusyRef: RefObject<boolean>;
  abortRef: RefObject<AbortController | null>;
  busyKey: 'isUploading' | 'isDeleting';
  errorKey: 'submitError' | 'deleteError';
  setState: (updater: (prev: AvatarState) => AvatarState) => void;
  onProfileUpdated: (next: ProfileResponse) => void;
};

function resolveAvatarErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message;
  }
  if (error instanceof Error && error.message !== '') {
    return error.message;
  }
  return getApiErrorMessage(error, API_ERROR_MESSAGES.GENERIC);
}

async function runAvatarRequest(
  params: AvatarRunParams,
  request: (signal: AbortSignal, requestEpoch: number) => Promise<ProfileResponse | null>,
  toast: { title: string; text: string; variant: 'success' | 'info' },
): Promise<void> {
  if (params.isBusyRef.current) {
    return;
  }
  const requestEpoch = useAuthStore.getState().sessionEpoch;
  const controller = new AbortController();
  params.abortRef.current = controller;
  params.isBusyRef.current = true;
  params.setState((prev) => ({ ...prev, [params.busyKey]: true, [params.errorKey]: null }));
  try {
    const updated = await request(controller.signal, requestEpoch);
    if (
      updated !== null &&
      !controller.signal.aborted &&
      useAuthStore.getState().sessionEpoch === requestEpoch
    ) {
      params.onProfileUpdated(updated);
      params.setState(() => INITIAL_AVATAR_STATE);
      showToast({ key: PROFILE_TOAST_KEYS.AVATAR, ...toast });
    }
  } catch (error) {
    if (!controller.signal.aborted && useAuthStore.getState().sessionEpoch === requestEpoch) {
      const msg = resolveAvatarErrorMessage(error);
      params.setState((prev) => ({ ...prev, [params.errorKey]: msg }));
    }
  } finally {
    params.isBusyRef.current = false;
    if (useAuthStore.getState().sessionEpoch === requestEpoch) {
      params.setState((prev) => ({ ...prev, [params.busyKey]: false }));
    }
  }
}

export function runUploadAvatar(
  params: Omit<AvatarRunParams, 'busyKey' | 'errorKey'>,
  file: File,
  crop: AvatarCropState,
): Promise<void> {
  return runAvatarRequest(
    { ...params, busyKey: 'isUploading', errorKey: 'submitError' },
    async (signal, requestEpoch) => {
      const croppedFile = await exportCroppedAvatarFile(file, crop);
      if (signal.aborted || useAuthStore.getState().sessionEpoch !== requestEpoch) {
        return null;
      }
      return uploadAvatar(croppedFile, { signal });
    },
    {
      title: AVATAR_TEXTS.TOAST_UPLOADED_TITLE,
      text: AVATAR_TEXTS.TOAST_UPLOADED_TEXT,
      variant: 'success',
    },
  );
}

export function runDeleteAvatar(
  params: Omit<AvatarRunParams, 'busyKey' | 'errorKey'>,
): Promise<void> {
  return runAvatarRequest(
    { ...params, busyKey: 'isDeleting', errorKey: 'deleteError' },
    (signal) => deleteAvatar({ signal }),
    {
      title: AVATAR_TEXTS.TOAST_DELETED_TITLE,
      text: AVATAR_TEXTS.TOAST_DELETED_TEXT,
      variant: 'info',
    },
  );
}
