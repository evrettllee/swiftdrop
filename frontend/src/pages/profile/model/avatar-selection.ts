import type { RefObject } from 'react';
import { useAuthStore } from '@/shared/session';
import { AVATAR_TEXTS } from '../config/avatar';
import { INITIAL_AVATAR_CROP } from './avatar-crop-math';
import type { AvatarState } from './avatar-requests';
import { validateAndInspectAvatarFile } from './avatar-validation';

function applyPreparedFile(
  file: File,
  imageSize: { width: number; height: number },
  setState: (updater: (prev: AvatarState) => AvatarState) => void,
): void {
  const nextPreviewUrl = URL.createObjectURL(file);
  setState((prev) => {
    if (!prev.isOpen) {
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
    selectedFile: null,
    previewUrl: null,
    imageSize: null,
    crop: INITIAL_AVATAR_CROP,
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
  setState((prev) => ({ ...prev, submitError: null, validationError: null, isPreparing: true }));

  try {
    const imageSize = await validateAndInspectAvatarFile(file);
    if (
      selectionTokenRef.current === token &&
      useAuthStore.getState().sessionEpoch === selectEpoch
    ) {
      applyPreparedFile(file, imageSize, setState);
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
