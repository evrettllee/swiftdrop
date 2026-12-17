import type { ConfigService } from '@nestjs/config';
import type { JwtService } from '@nestjs/jwt';
import { ROLE } from '@/common/enums/role.enum';
import { ACCESS_COOKIE_NAME } from '@/modules/auth/constants/tokens.constants';
import type { UsersService } from '@/modules/users/services/users.service';
import { SocketAuthService } from './socket-auth.service';

describe('SocketAuthService', () => {
  it.each(['0', '-3', 'abc', '1.5'])('should reject non-positive-integer sub %s', async (sub) => {
    const jwt = { verifyAsync: jest.fn().mockResolvedValue({ sub, iat: 100, exp: 9999 }) };
    const findById = jest.fn();
    const service = new SocketAuthService(
      jwt as unknown as JwtService,
      { findById } as unknown as UsersService,
      { getOrThrow: () => 'test-secret' } as unknown as ConfigService,
    );

    await expect(service.authenticate(`${ACCESS_COOKIE_NAME}=token`)).resolves.toBeNull();
    expect(findById).not.toHaveBeenCalled();
  });

  it('should authenticate valid positive integer sub for an active user', async () => {
    const jwt = { verifyAsync: jest.fn().mockResolvedValue({ sub: 7, iat: 200, exp: 9999 }) };
    const findById = jest.fn().mockResolvedValue({
      userId: 7,
      email: 'u@example.com',
      firstName: 'Иван',
      lastName: 'Иванов',
      phone: '+375291112233',
      roleName: ROLE.CLIENT,
      isBlocked: false,
      sessionsValidAfter: null,
      avatarKey: null,
      emailVerifiedAt: new Date(),
      passwordHash: 'hash',
      lastLoginAt: new Date(),
    });
    const service = new SocketAuthService(
      jwt as unknown as JwtService,
      { findById } as unknown as UsersService,
      { getOrThrow: () => 'test-secret' } as unknown as ConfigService,
    );

    const session = await service.authenticate(`${ACCESS_COOKIE_NAME}=token`);

    expect(findById).toHaveBeenCalledWith(7);
    expect(session?.user.userId).toBe(7);
  });
});
