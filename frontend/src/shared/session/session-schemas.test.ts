import { expect, test } from '@playwright/test';
import { authUserSchema, ROLE } from './auth-user';
import { PASSWORD_LINK_KIND, passwordLinkSchema } from './password-link';
import { useAuthStore } from './session-store';

test('should parse explicit emailVerified and default missing field to true', () => {
  const unverified = authUserSchema.parse({
    userId: 1,
    firstName: 'Иван',
    lastName: 'Петров',
    email: 'ivan@example.com',
    phone: '+375291234567',
    role: ROLE.CLIENT,
    emailVerified: false,
  });

  const legacyPayload = authUserSchema.parse({
    userId: 2,
    firstName: 'Анна',
    lastName: 'Смирнова',
    email: 'anna@example.com',
    phone: null,
    role: ROLE.COURIER,
  });

  expect(unverified.emailVerified).toBe(false);
  expect(legacyPayload.emailVerified).toBe(true);
});

test('should accept recovery links alongside invite and reset', () => {
  const recovery = passwordLinkSchema.parse({
    kind: PASSWORD_LINK_KIND.RECOVERY,
    firstName: 'Иван',
    email: 'ivan@example.com',
    role: ROLE.CLIENT,
  });

  expect(recovery.kind).toBe(PASSWORD_LINK_KIND.RECOVERY);
});

test('should mark email as verified and clear resend cooldown in auth store', () => {
  useAuthStore.setState({
    user: {
      userId: 7,
      firstName: 'Иван',
      lastName: 'Петров',
      email: 'ivan@example.com',
      phone: '+375291234567',
      role: ROLE.CLIENT,
      emailVerified: false,
    },
    verificationCooldownUntilMs: Date.now() + 30_000,
  });

  useAuthStore.getState().markEmailVerified();

  expect(useAuthStore.getState().user?.emailVerified).toBe(true);
  expect(useAuthStore.getState().verificationCooldownUntilMs).toBeNull();

  useAuthStore.setState({ user: null, verificationCooldownUntilMs: null });
});
