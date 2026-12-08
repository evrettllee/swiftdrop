import { type RefObject, useEffect, useRef, useState } from 'react';
import { useOnSessionChange } from '@/shared/session';
import type { ProfileResponse } from '../api/profile-api';
import { type AvatarCropState, clampAvatarCrop, INITIAL_AVATAR_CROP } from './avatar-crop-math';
import {
  type AvatarState,
  INITIAL_AVATAR_STATE,
  runDeleteAvatar,
  runUploadAvatar,
} from './avatar-requests';
import { prepareSelectedAvatar } from './avatar-selection';

function useAvatarLifecycle(previewUrl: string | null, onReset: () => void) {
  const abortRef = useRef<AbortController | null>(null);
  const isBusyRef = useRef(false);
  const selectionTokenRef = useRef(0);

  useOnSessionChange(() => {
    selectionTokenRef.current += 1;
    abortRef.current?.abort();
    isBusyRef.current = false;
    onReset();
  });

  useEffect(() => {
    return () => {
      if (previewUrl !== null) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  useEffect(() => () => abortRef.current?.abort(), []);

  return { abortRef, isBusyRef, selectionTokenRef };
}

function buildCropAndModalActions(
  isBusyRef: RefObject<boolean>,
  abortRef: RefObject<AbortController | null>,
  selectionTokenRef: RefObject<number>,
  setState: (updater: (prev: AvatarState) => AvatarState) => void,
) {
  return {
    selectFile: (file: File | null) =>
      file !== null && !isBusyRef.current
        ? void prepareSelectedAvatar(file, selectionTokenRef, setState)
        : undefined,
    closeCrop: () => {
      if (!isBusyRef.current) {
        selectionTokenRef.current += 1;
        abortRef.current?.abort();
        setState(() => INITIAL_AVATAR_STATE);
      }
    },
    openDeleteConfirm: () => {
      if (!isBusyRef.current) {
        selectionTokenRef.current += 1;
        setState((prev) => ({
          ...prev,
          validationError: null,
          isDeleteConfirmOpen: true,
          deleteError: null,
        }));
      }
    },
    closeDeleteConfirm: () => {
      if (!isBusyRef.current) {
        setState((prev) => ({ ...prev, isDeleteConfirmOpen: false, deleteError: null }));
      }
    },
    clearValidationError: () => setState((prev) => ({ ...prev, validationError: null })),
  };
}

export function useAvatarManager({
  onProfileUpdated,
}: {
  onProfileUpdated: (next: ProfileResponse) => void;
}) {
  const [state, setState] = useState(INITIAL_AVATAR_STATE);
  const { abortRef, isBusyRef, selectionTokenRef } = useAvatarLifecycle(state.previewUrl, () =>
    setState(INITIAL_AVATAR_STATE),
  );
  const isCropOpen = state.previewUrl !== null && state.imageSize !== null;
  const actions = buildCropAndModalActions(isBusyRef, abortRef, selectionTokenRef, setState);

  return {
    ...state,
    isCropOpen,
    ...actions,
    updateCrop: (updater: (prev: AvatarCropState) => AvatarCropState) =>
      setState((prev) =>
        prev.imageSize === null
          ? prev
          : {
              ...prev,
              submitError: null,
              crop: clampAvatarCrop(updater(prev.crop), prev.imageSize),
            },
      ),
    resetCrop: () => setState((prev) => ({ ...prev, crop: INITIAL_AVATAR_CROP })),
    saveAvatar: () =>
      state.selectedFile === null || state.imageSize === null || state.isPreparing
        ? Promise.resolve()
        : runUploadAvatar(
            { isBusyRef, abortRef, setState, onProfileUpdated },
            state.selectedFile,
            state.crop,
          ),
    confirmDelete: () => runDeleteAvatar({ isBusyRef, abortRef, setState, onProfileUpdated }),
  };
}
