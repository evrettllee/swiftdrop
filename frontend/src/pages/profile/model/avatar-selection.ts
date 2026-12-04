import type { RefObject } from 'react';
import { useAuthStore } from '@/shared/session';
import { AVATAR_TEXTS } from '../config/avatar';
import { INITIAL_AVATAR_CROP } from './avatar-crop-math';
import type { AvatarState } from './avatar-requests';
import { validateAndInspectAvatarFile } from './avatar-validation';

function applyPreparedFile(
  file: File,
  imageSize: { width: number; height: number },
  token: number,
  selectionTokenRef: RefObject<number>,
  setState: (updater: (prev: AvatarState) => AvatarState) => void,
): void {
  const nextPreviewUrl = URL.createObjectURL(file);
  setState((prev) => {
    if (selectionTokenRef.current !== token) {
      URL.revokeObjectURL(nextPreviewUrl);
      return prev;
    }
    return {
      ...prev,
      selectedFile: file,
      previewUrl: nextPreviewUrl,
      imageSize,
      crop: INITIAL_AVATAR_CROP,
      isPreparing: false,
      validationError: null,
      submitError: null,
    };
  });
}

function applyPrepareFailure(
  error: unknown,
  setState: (updater: (prev: AvatarState) => AvatarState) => void,
): void {
  const validationError =
    error instanceof Error && error.message !== '' ? error.message : AVATAR_TEXTS.ERROR_DECODE;
  setState((prev) => ({
    ...prev,
    isPreparing: false,
    validationError,
  }));
}

export async function prepareSelectedAvatar(
  file: File,
  selectionTokenRef: RefObject<number>,
  setState: (updater: (prev: AvatarState) => AvatarState) => void,
): Promise<void> {
  const token = selectionTokenRef.current + 1;
  selectionTokenRef.current = token;
  const selectEpoch = useAuthStore.getState().sessionEpoch;
  setState((prev) => ({
    ...prev,
    isDeleteConfirmOpen: false,
    deleteError: null,
    submitError: null,
    validationError: null,
    isPreparing: true,
  }));

  try {
    const imageSize = await validateAndInspectAvatarFile(file);
    if (
      selectionTokenRef.current === token &&
      useAuthStore.getState().sessionEpoch === selectEpoch
    ) {
      applyPreparedFile(file, imageSize, token, selectionTokenRef, setState);
    }
  } catch (error) {
    if (
      selectionTokenRef.current === token &&
      useAuthStore.getState().sessionEpoch === selectEpoch
    ) {
      applyPrepareFailure(error, setState);
    }
  }
}
