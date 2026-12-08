import { expect, test } from '@playwright/test';
import { authUserSchema, ROLE } from './auth-user';
import { PASSWORD_LINK_KIND, passwordLinkSchema } from './password-link';
import { useAuthStore } from './session-store';

test('should require explicit emailVerified and avatarUrl on authUserSchema', () => {
  const unverified = authUserSchema.parse({
    userId: 1,
    firstName: 'Иван',
    lastName: 'Петров',
    email: 'ivan@example.com',
    phone: '+375291234567',
    role: ROLE.CLIENT,
    emailVerified: false,
    avatarUrl: null,
  });

  const verifiedWithAvatar = authUserSchema.parse({
    userId: 2,
    firstName: 'Анна',
    lastName: 'Смирнова',
    email: 'anna@example.com',
    phone: null,
    role: ROLE.COURIER,
    emailVerified: true,
    avatarUrl: '/api/profile/avatar?v=1700000000',
  });

  const missingEmailVerified = authUserSchema.safeParse({
    userId: 3,
    firstName: 'Олег',
    lastName: 'Ким',
    email: 'oleg@example.com',
    phone: null,
    role: ROLE.CLIENT,
    avatarUrl: null,
  });

  const missingAvatar = authUserSchema.safeParse({
    userId: 4,
    firstName: 'Олег',
    lastName: 'Ким',
    email: 'oleg@example.com',
    phone: null,
    role: ROLE.CLIENT,
    emailVerified: true,
  });

  expect(unverified.emailVerified).toBe(false);
  expect(unverified.avatarUrl).toBeNull();
  expect(verifiedWithAvatar.emailVerified).toBe(true);
  expect(verifiedWithAvatar.avatarUrl).toBe('/api/profile/avatar?v=1700000000');
  expect(missingEmailVerified.success).toBe(false);
  expect(missingAvatar.success).toBe(false);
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
      avatarUrl: null,
    },
    verificationCooldownUntilMs: Date.now() + 30_000,
  });

  useAuthStore.getState().markEmailVerified();

  expect(useAuthStore.getState().user?.emailVerified).toBe(true);
  expect(useAuthStore.getState().verificationCooldownUntilMs).toBeNull();

  useAuthStore.setState({ user: null, verificationCooldownUntilMs: null });
});

test('should sync matching user updates and ignore stale user mismatches', () => {
  const baseUser = {
    userId: 7,
    firstName: 'Иван',
    lastName: 'Петров',
    email: 'ivan@example.com',
    phone: '+375291234567',
    role: ROLE.CLIENT,
    emailVerified: false,
    avatarUrl: null,
  };
  useAuthStore.setState({ user: baseUser, verificationCooldownUntilMs: Date.now() + 30_000 });

  useAuthStore.getState().syncUser({
    ...baseUser,
    userId: 8,
    firstName: 'Чужой',
  });
  expect(useAuthStore.getState().user?.firstName).toBe('Иван');

  useAuthStore.getState().syncUser({
    ...baseUser,
    firstName: 'Максим',
    email: 'maxim@example.com',
    emailVerified: true,
    avatarUrl: '/api/profile/avatar?v=1',
  });

  expect(useAuthStore.getState().user?.firstName).toBe('Максим');
  expect(useAuthStore.getState().user?.avatarUrl).toBe('/api/profile/avatar?v=1');
  expect(useAuthStore.getState().verificationCooldownUntilMs).toBeNull();

  useAuthStore.setState({ user: null, verificationCooldownUntilMs: null });
});

test('should reject stale syncUser updates when sessionEpoch changes even for the same userId', () => {
  const baseUser = {
    userId: 7,
    firstName: 'Иван',
    lastName: 'Петров',
    email: 'ivan@example.com',
    phone: '+375291234567',
    role: ROLE.CLIENT,
    emailVerified: false,
    avatarUrl: null,
  };
  useAuthStore.setState({ user: baseUser, sessionEpoch: 3, verificationCooldownUntilMs: null });

  useAuthStore.getState().syncUser({ ...baseUser, firstName: 'Старый' }, 2);
  expect(useAuthStore.getState().user?.firstName).toBe('Иван');

  useAuthStore.getState().syncUser({ ...baseUser, firstName: 'Текущий' }, 3);
  expect(useAuthStore.getState().user?.firstName).toBe('Текущий');

  useAuthStore.setState({ user: null, verificationCooldownUntilMs: null });
});
