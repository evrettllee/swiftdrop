import { useEffect, useRef, useState } from 'react';
import { useOnSessionChange } from '@/shared/session';
import type { ProfileResponse } from '../api/profile-api';
import { type AvatarCropState, clampAvatarCrop, INITIAL_AVATAR_CROP } from './avatar-crop-math';
import { INITIAL_AVATAR_STATE, runDeleteAvatar, runUploadAvatar } from './avatar-requests';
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

export function useAvatarManager({
  onProfileUpdated,
}: {
  onProfileUpdated: (next: ProfileResponse) => void;
}) {
  const [state, setState] = useState(INITIAL_AVATAR_STATE);
  const { abortRef, isBusyRef, selectionTokenRef } = useAvatarLifecycle(state.previewUrl, () =>
    setState(INITIAL_AVATAR_STATE),
  );

  return {
    ...state,
    openDialog: () => {
      selectionTokenRef.current += 1;
      setState({ ...INITIAL_AVATAR_STATE, isOpen: true });
    },
    closeDialog: () => {
      if (!isBusyRef.current) {
        selectionTokenRef.current += 1;
        abortRef.current?.abort();
        setState(INITIAL_AVATAR_STATE);
      }
    },
    selectFile: (file: File | null) => {
      if (file !== null && !isBusyRef.current) {
        void prepareSelectedAvatar(file, selectionTokenRef, setState);
      }
    },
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
            { isBusyRef, abortRef, busyKey: 'isUploading', setState, onProfileUpdated },
            state.selectedFile,
            state.crop,
          ),
    removeAvatar: () =>
      runDeleteAvatar({ isBusyRef, abortRef, busyKey: 'isDeleting', setState, onProfileUpdated }),
  };
}
