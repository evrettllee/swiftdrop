import { ROLE } from '@/common/enums/role.enum';
import type { UserWithAvatar } from '@/modules/users/types/users.types';
import { toAuthUser } from './auth-user.mapper';

function baseUser(overrides: Partial<UserWithAvatar> = {}): UserWithAvatar {
  const now = new Date('2026-11-30T10:00:00.000Z');

  return {
    userId: 7,
    roleId: 1,
    firstName: 'Анна',
    lastName: 'Ковалёва',
    email: 'anna@example.com',
    passwordHash: 'hash',
    phone: '+375291112233',
    isBlocked: false,
    emailVerifiedAt: now,
    deletedAt: null,
    lastLoginAt: now,
    sessionsValidAfter: now,
    createdAt: now,
    avatarUpdatedAt: null,
    ...overrides,
  };
}

describe('toAuthUser', () => {
  it('should return null avatarUrl when user has no custom avatar', () => {
    const authUser = toAuthUser(baseUser(), ROLE.CLIENT);

    expect(authUser.avatarUrl).toBeNull();
  });

  it('should return versioned own avatarUrl when user has avatarUpdatedAt', () => {
    const updatedAt = new Date('2026-11-30T15:30:00.000Z');
    const authUser = toAuthUser(baseUser({ avatarUpdatedAt: updatedAt }), ROLE.COURIER);

    expect(authUser.avatarUrl).toBe(`/api/profile/avatar?v=${updatedAt.getTime()}`);
  });
});
