import { expect, test } from '@playwright/test';
import { AVATAR_MAX_BYTES, AVATAR_TEXTS } from '../config/avatar';
import { SECURITY_TEXTS } from '../config/security';
import { profileSchema, REAUTH_OPERATION, toAuthUser } from '../api/profile-schemas';
import { validateAvatarFile } from './avatar-validation';
import {
  buildChangeEmailSchema,
  buildPersonalInfoSchema,
  changePasswordFormSchema,
  initialPasswordFormSchema,
} from './profile-forms';

test('should parse full profile payload and convert to AuthUser cleanly', () => {
  const parsed = profileSchema.parse({
    userId: 42,
    firstName: 'Иван',
    lastName: 'Петров',
    email: 'ivan@example.com',
    phone: '+375291112233',
    role: 'courier',
    avatarUrl: '/api/profile/avatar?v=12345',
    emailVerified: true,
    hasPassword: false,
    oauthProviders: ['google', 'yandex'],
    pendingEmailChange: {
      targetEmail: 'new@example.com',
      expiresAt: '2026-12-02T19:00:00.000Z',
    },
    createdAt: '2026-10-01T10:00:00.000Z',
    lastLoginAt: null,
  });

  const authUser = toAuthUser(parsed);
  expect(authUser.avatarUrl).toBe('/api/profile/avatar?v=12345');
  expect(authUser.emailVerified).toBe(true);
  expect(parsed.oauthProviders).toEqual(['google', 'yandex']);
  expect(REAUTH_OPERATION.SET_PASSWORD).toBe('set_password');
});

test('should validate allowed avatar mime types and 5 MiB size limit', () => {
  const validPng = new File([new Uint8Array(128)], 'avatar.png', { type: 'image/png' });
  const badSvg = new File(['<svg/>'], 'avatar.svg', { type: 'image/svg+xml' });
  const emptyFile = new File([], 'empty.jpg', { type: 'image/jpeg' });
  const hugeBlob = new File([new Uint8Array(AVATAR_MAX_BYTES + 1)], 'huge.webp', {
    type: 'image/webp',
  });

  expect(validateAvatarFile(validPng)).toBeNull();
  expect(validateAvatarFile(badSvg)).toBe(AVATAR_TEXTS.ERROR_TYPE);
  expect(validateAvatarFile(emptyFile)).toBe(AVATAR_TEXTS.ERROR_SIZE);
  expect(validateAvatarFile(hugeBlob)).toBe(AVATAR_TEXTS.ERROR_SIZE);
});

test('should validate personal info, email change, and password schemas accurately', () => {
  const optionalPhoneSchema = buildPersonalInfoSchema(false);
  expect(
    optionalPhoneSchema.safeParse({ firstName: 'Анна', lastName: 'Тестова', phone: '' }).success,
  ).toBe(true);

  const requiredPhoneSchema = buildPersonalInfoSchema(true);
  expect(
    requiredPhoneSchema.safeParse({ firstName: 'Анна', lastName: 'Тестова', phone: '' }).success,
  ).toBe(false);

  const emailSchema = buildChangeEmailSchema('User@Example.com', false);
  const sameEmail = emailSchema.safeParse({ newEmail: 'user@example.com', currentPassword: '' });
  expect(sameEmail.success).toBe(false);
  if (!sameEmail.success) {
    expect(sameEmail.error.issues[0]?.message).toBe(SECURITY_TEXTS.EMAIL_SAME_ERROR);
  }

  expect(
    initialPasswordFormSchema.safeParse({
      newPassword: 'Strong-Pass-2026!',
      confirmPassword: 'Strong-Pass-2026!',
    }).success,
  ).toBe(true);

  expect(
    changePasswordFormSchema.safeParse({
      currentPassword: 'Old-Pass-2026!',
      newPassword: 'Strong-Pass-2026!',
      confirmPassword: 'Different-Pass-2026!',
    }).success,
  ).toBe(false);
});
