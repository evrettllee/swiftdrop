import type { ConfigService } from '@nestjs/config';
import type { JwtService } from '@nestjs/jwt';
import { ROLE } from '@/common/enums/role.enum';
import type { Database } from '@/database/database.module';
import { ACCESS_COOKIE_NAME } from '@/modules/auth/constants/tokens.constants';
import { hashOpaqueToken } from '@/modules/auth/utils/opaque-token';
import type { UsersService } from '@/modules/users/services/users.service';
import { SocketAuthService } from './socket-auth.service';

const ACTIVE_USER = {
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
};

function fakeDb(active: boolean): Database {
  const limit = jest.fn().mockResolvedValue(active ? [{ tokenId: 1 }] : []);
  const where = jest.fn(() => ({ limit }));
  const from = jest.fn(() => ({ where }));
  const select = jest.fn(() => ({ from }));
  return { select } as unknown as Database;
}

describe('SocketAuthService', () => {
  it.each(['0', '-3', 'abc', '1.5'])('should reject non-positive-integer sub %s', async (sub) => {
    const jwt = {
      verifyAsync: jest.fn().mockResolvedValue({ sub, sid: 'sid-1', iat: 100, exp: 9999 }),
    };
    const findById = jest.fn();
    const service = new SocketAuthService(
      jwt as unknown as JwtService,
      { findById } as unknown as UsersService,
      { getOrThrow: () => 'test-secret' } as unknown as ConfigService,
      fakeDb(true),
    );

    await expect(service.authenticate(`${ACCESS_COOKIE_NAME}=token`)).resolves.toBeNull();
    expect(findById).not.toHaveBeenCalled();
  });

  it('should reject tokens missing sid and sessions without active refresh token', async () => {
    const noSid = new SocketAuthService(
      {
        verifyAsync: jest.fn().mockResolvedValue({ sub: '7', iat: 200, exp: 9999 }),
      } as unknown as JwtService,
      { findById: jest.fn() } as unknown as UsersService,
      { getOrThrow: () => 'test-secret' } as unknown as ConfigService,
      fakeDb(true),
    );
    await expect(noSid.authenticate(`${ACCESS_COOKIE_NAME}=token`)).resolves.toBeNull();

    const revoked = new SocketAuthService(
      {
        verifyAsync: jest.fn().mockResolvedValue({ sub: '7', sid: 'sid-1', iat: 200, exp: 9999 }),
      } as unknown as JwtService,
      { findById: jest.fn().mockResolvedValue(ACTIVE_USER) } as unknown as UsersService,
      { getOrThrow: () => 'test-secret' } as unknown as ConfigService,
      fakeDb(false),
    );
    await expect(revoked.authenticate(`${ACCESS_COOKIE_NAME}=token`)).resolves.toBeNull();
  });

  it('should authenticate valid positive integer sub with active sid and opaque sessionKey', async () => {
    const jwt = {
      verifyAsync: jest.fn().mockResolvedValue({ sub: '7', sid: 'sid-raw', iat: 200, exp: 9999 }),
    };
    const findById = jest.fn().mockResolvedValue(ACTIVE_USER);
    const service = new SocketAuthService(
      jwt as unknown as JwtService,
      { findById } as unknown as UsersService,
      { getOrThrow: () => 'test-secret' } as unknown as ConfigService,
      fakeDb(true),
    );

    const session = await service.authenticate(`${ACCESS_COOKIE_NAME}=token`);

    expect(jwt.verifyAsync).toHaveBeenCalledWith('token', {
      secret: 'test-secret',
      algorithms: ['HS256'],
    });
    expect(findById).toHaveBeenCalledWith(7);
    expect(session?.user.userId).toBe(7);
    expect(session?.sessionKey).toBe(hashOpaqueToken('sid-raw'));
    expect(session?.sessionKey).not.toBe('sid-raw');
  });
});
