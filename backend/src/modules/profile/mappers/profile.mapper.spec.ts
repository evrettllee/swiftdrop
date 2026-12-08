import { OAUTH_PROVIDER } from '@/common/enums/oauth-provider.enum';
import { ROLE } from '@/common/enums/role.enum';
import { toProfileResponse } from './profile.mapper';

describe('toProfileResponse', () => {
  it('should expose only safe profile fields and strip passwordHash and internal tokens', () => {
    const createdAt = new Date('2026-10-01T10:00:00.000Z');
    const lastLoginAt = new Date('2026-11-29T12:00:00.000Z');
    const result = toProfileResponse(
      {
        userId: 7,
        roleId: 1,
        roleName: ROLE.CLIENT,
        firstName: 'Мария',
        lastName: 'Иванова',
        email: 'maria@example.com',
        passwordHash: 'secret-argon2-hash',
        phone: '+375291112233',
        isBlocked: false,
        emailVerifiedAt: createdAt,
        deletedAt: null,
        lastLoginAt,
        sessionsValidAfter: createdAt,
        createdAt,
        avatarUpdatedAt: lastLoginAt,
      },
      [OAUTH_PROVIDER.GOOGLE],
      { targetEmail: 'new@example.com', expiresAt: '2026-11-29T12:10:00.000Z' },
    );

    expect(result).toEqual({
      userId: 7,
      firstName: 'Мария',
      lastName: 'Иванова',
      email: 'maria@example.com',
      phone: '+375291112233',
      role: ROLE.CLIENT,
      avatarUrl: `/api/profile/avatar?v=${lastLoginAt.getTime()}`,
      emailVerified: true,
      hasPassword: true,
      oauthProviders: [OAUTH_PROVIDER.GOOGLE],
      pendingEmailChange: {
        targetEmail: 'new@example.com',
        expiresAt: '2026-11-29T12:10:00.000Z',
      },
      createdAt: createdAt.toISOString(),
      lastLoginAt: lastLoginAt.toISOString(),
    });
    expect(JSON.stringify(result)).not.toContain('secret-argon2-hash');
    expect(result).not.toHaveProperty('isBlocked');
    expect(result).not.toHaveProperty('sessionsValidAfter');
  });
});
