import type { ConfigService } from '@nestjs/config';
import type { JwtService } from '@nestjs/jwt';
import { ROLE } from '@/common/enums/role.enum';
import type { Database } from '@/database/database.module';
import { ACCESS_COOKIE_NAME } from '@/modules/auth/constants/tokens.constants';
import { hashOpaqueToken } from '@/modules/auth/utils/opaque-token';
import { SocketAuthService } from './socket-auth.service';

const ACTIVE_ROW = {
  user: {
    userId: 7,
    email: 'u@example.com',
    firstName: 'Иван',
    lastName: 'Иванов',
    phone: '+375291112233',
    isBlocked: false,
    sessionsValidAfter: null,
    emailVerifiedAt: new Date(),
    passwordHash: 'hash',
    lastLoginAt: new Date(),
  },
  roleName: ROLE.CLIENT,
  avatarUpdatedAt: null,
};

function fakeDb(active: boolean): { db: Database; select: jest.Mock; limit: jest.Mock } {
  const limit = jest.fn().mockResolvedValue(active ? [ACTIVE_ROW] : []);
  const where = jest.fn(() => ({ limit }));
  const leftJoin = jest.fn(() => ({ where }));
  const innerJoin = jest.fn(() => ({ leftJoin }));
  const from = jest.fn(() => ({ where, innerJoin }));
  const select = jest.fn(() => ({ from }));
  return { db: { select } as unknown as Database, select, limit };
}

describe('SocketAuthService', () => {
  it.each(['0', '-3', 'abc', '1.5'])('should reject non-positive-integer sub %s', async (sub) => {
    const jwt = {
      verifyAsync: jest.fn().mockResolvedValue({ sub, sid: 'sid-1', iat: 100, exp: 9999 }),
    };
    const { db, limit } = fakeDb(true);
    const service = new SocketAuthService(
      jwt as unknown as JwtService,
      { getOrThrow: () => 'test-secret' } as unknown as ConfigService,
      db,
    );

    await expect(service.authenticate(`${ACCESS_COOKIE_NAME}=token`)).resolves.toBeNull();
    expect(limit).not.toHaveBeenCalled();
  });

  it('should reject tokens missing sid and sessions without active refresh token', async () => {
    const noSidDb = fakeDb(true);
    const noSid = new SocketAuthService(
      {
        verifyAsync: jest.fn().mockResolvedValue({ sub: '7', iat: 200, exp: 9999 }),
      } as unknown as JwtService,
      { getOrThrow: () => 'test-secret' } as unknown as ConfigService,
      noSidDb.db,
    );
    await expect(noSid.authenticate(`${ACCESS_COOKIE_NAME}=token`)).resolves.toBeNull();
    expect(noSidDb.limit).not.toHaveBeenCalled();

    const revoked = new SocketAuthService(
      {
        verifyAsync: jest.fn().mockResolvedValue({ sub: '7', sid: 'sid-1', iat: 200, exp: 9999 }),
      } as unknown as JwtService,
      { getOrThrow: () => 'test-secret' } as unknown as ConfigService,
      fakeDb(false).db,
    );
    await expect(revoked.authenticate(`${ACCESS_COOKIE_NAME}=token`)).resolves.toBeNull();
  });

  it('should authenticate valid positive integer sub with active sid and opaque sessionKey', async () => {
    const jwt = {
      verifyAsync: jest.fn().mockResolvedValue({ sub: '7', sid: 'sid-raw', iat: 200, exp: 9999 }),
    };
    const { db, limit } = fakeDb(true);
    const service = new SocketAuthService(
      jwt as unknown as JwtService,
      { getOrThrow: () => 'test-secret' } as unknown as ConfigService,
      db,
    );

    const session = await service.authenticate(`${ACCESS_COOKIE_NAME}=token`);

    expect(jwt.verifyAsync).toHaveBeenCalledWith('token', {
      secret: 'test-secret',
      algorithms: ['HS256'],
    });
    expect(limit).toHaveBeenCalledTimes(1);
    expect(session?.user.userId).toBe(7);
    expect(session?.sessionKey).toBe(hashOpaqueToken('sid-raw'));
    expect(session?.sessionKey).not.toBe('sid-raw');
  });
});
