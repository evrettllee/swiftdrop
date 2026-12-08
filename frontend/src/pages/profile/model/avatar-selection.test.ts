import { expect, test } from '@playwright/test';
import { AUTH_STATUS, ROLE, useAuthStore } from '@/shared/session';
import { AVATAR_TEXTS } from '../config/avatar';
import { INITIAL_AVATAR_CROP } from './avatar-crop-math';
import { type AvatarState, INITIAL_AVATAR_STATE } from './avatar-requests';
import { prepareSelectedAvatar } from './avatar-selection';

function createContainer(initial: AvatarState) {
  let state = initial;
  const setState = (updater: (prev: AvatarState) => AvatarState) => {
    state = updater(state);
  };
  return { get: () => state, setState };
}

test('should keep existing crop image on invalid replacement and report validation error cleanly', async () => {
  useAuthStore.setState({
    status: AUTH_STATUS.AUTHENTICATED,
    sessionEpoch: 1,
    user: {
      userId: 7,
      firstName: 'Анна',
      lastName: 'Тестова',
      email: 'anna@example.com',
      phone: null,
      role: ROLE.CLIENT,
      emailVerified: true,
      avatarUrl: null,
    },
  });

  const existingFile = new File([new Uint8Array(64)], 'valid.png', { type: 'image/png' });
  const container = createContainer({
    ...INITIAL_AVATAR_STATE,
    selectedFile: existingFile,
    previewUrl: 'blob:existing-preview',
    imageSize: { width: 400, height: 300 },
    crop: { zoom: 1.5, centerX: 0.4, centerY: 0.6 },
  });
  const tokenRef = { current: 1 };
  const badSvg = new File(['<svg/>'], 'bad.svg', { type: 'image/svg+xml' });

  await prepareSelectedAvatar(badSvg, tokenRef, container.setState);

  const next = container.get();
  expect(next.isPreparing).toBe(false);
  expect(next.validationError).toBe(AVATAR_TEXTS.ERROR_TYPE);
  expect(next.selectedFile).toBe(existingFile);
  expect(next.previewUrl).toBe('blob:existing-preview');
  expect(next.crop).toEqual({ zoom: 1.5, centerX: 0.4, centerY: 0.6 });

  const initialContainer = createContainer({ ...INITIAL_AVATAR_STATE, crop: INITIAL_AVATAR_CROP });
  await prepareSelectedAvatar(badSvg, tokenRef, initialContainer.setState);
  expect(initialContainer.get().previewUrl).toBeNull();
  expect(initialContainer.get().imageSize).toBeNull();
  expect(initialContainer.get().validationError).toBe(AVATAR_TEXTS.ERROR_TYPE);
});
