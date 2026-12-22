import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ROLE } from '@/common/enums/role.enum';
import { ENV_KEYS } from '@/config/env.constants';
import type { Database } from '@/database/database.module';
import type { AuthenticatedRequest, IssuedAccessTokenPayload } from '../types/auth.types';
import { JwtStrategy } from './jwt.strategy';

type SessionRow = {
  user: {
    userId: number;
    email: string;
    firstName: string;
    lastName: string;
    phone: string | null;
    isBlocked: boolean;
    sessionsValidAfter: Date | null;
    emailVerifiedAt: Date | null;
  };
  roleName: typeof ROLE.CLIENT;
  avatarUpdatedAt: Date | null;
};

function fakeDb(rows: SessionRow[]): { db: Database; select: jest.Mock } {
  const limit = jest.fn().mockResolvedValue(rows);
  const where = jest.fn(() => ({ limit }));
  const leftJoin = jest.fn(() => ({ where }));
  const innerJoin = jest.fn(() => ({ leftJoin }));
  const from = jest.fn(() => ({ where, innerJoin }));
  const select = jest.fn(() => ({ from }));
  return { db: { select } as unknown as Database, select };
}

const ACTIVE_ROW: SessionRow = {
  user: {
    userId: 7,
    email: 'u@example.com',
    firstName: 'Иван',
    lastName: 'Иванов',
    phone: null,
    isBlocked: false,
    sessionsValidAfter: null,
    emailVerifiedAt: new Date(),
  },
  roleName: ROLE.CLIENT,
  avatarUpdatedAt: null,
};

describe('JwtStrategy.validate', () => {
  const config = {
    getOrThrow: (key: string) =>
      key === ENV_KEYS.JWT_ACCESS_SECRET ? 'unit-test-jwt-secret-long-enough-32' : '',
  } as unknown as ConfigService;

  it.each(['0', '-5', '1.5', 'not-a-number', ''])(
    'should reject non-positive or non-integer subject %j without querying database',
    async (sub) => {
      const { db, select } = fakeDb([ACTIVE_ROW]);
      const strategy = new JwtStrategy(config, db);
      const request = {} as AuthenticatedRequest;
      const payload = {
        sub,
        role: ROLE.CLIENT,
        sid: 'session-1',
        iat: 1,
        exp: 9999999999,
      } as IssuedAccessTokenPayload;

      await expect(strategy.validate(request, payload)).rejects.toThrow(UnauthorizedException);
      expect(select).not.toHaveBeenCalled();
    },
  );

  it('should reject legacy access tokens without sid', async () => {
    const { db, select } = fakeDb([ACTIVE_ROW]);
    const strategy = new JwtStrategy(config, db);
    const request = {} as AuthenticatedRequest;
    const payload = {
      sub: '7',
      role: ROLE.CLIENT,
      iat: 1,
      exp: 9999999999,
    } as IssuedAccessTokenPayload;

    await expect(strategy.validate(request, payload)).rejects.toThrow(UnauthorizedException);
    expect(select).not.toHaveBeenCalled();
  });

  it('should reject revoked sessions when combined query returns no active row', async () => {
    const { db } = fakeDb([]);
    const strategy = new JwtStrategy(config, db);
    const request = {} as AuthenticatedRequest;
    const payload = {
      sub: '7',
      role: ROLE.CLIENT,
      sid: 'revoked-sid',
      iat: 1,
      exp: 9999999999,
    } as IssuedAccessTokenPayload;

    await expect(strategy.validate(request, payload)).rejects.toThrow(UnauthorizedException);
  });

  it('should reject tokens issued before sessionsValidAfter cutoff', async () => {
    const cutoffRow: SessionRow = {
      ...ACTIVE_ROW,
      user: { ...ACTIVE_ROW.user, sessionsValidAfter: new Date('2026-12-20T00:00:00.000Z') },
    };
    const { db } = fakeDb([cutoffRow]);
    const strategy = new JwtStrategy(config, db);
    const request = {} as AuthenticatedRequest;
    const payload = {
      sub: '7',
      role: ROLE.CLIENT,
      sid: 'sid-1',
      iat: Math.floor(new Date('2026-12-19T23:59:59.000Z').getTime() / 1000),
      exp: 9999999999,
    } as IssuedAccessTokenPayload;

    await expect(strategy.validate(request, payload)).rejects.toThrow(UnauthorizedException);
  });

  it('should validate active session in a single user query with EXISTS subquery', async () => {
    const { db, select } = fakeDb([ACTIVE_ROW]);
    const strategy = new JwtStrategy(config, db);
    const request = {} as AuthenticatedRequest;
    const payload = {
      sub: '7',
      role: ROLE.CLIENT,
      sid: 'active-sid',
      iat: 100,
      exp: 9999999999,
    } as IssuedAccessTokenPayload;

    const user = await strategy.validate(request, payload);

    expect(user.userId).toBe(7);
    expect(request.authSessionId).toBe('active-sid');
    expect(select).toHaveBeenCalledTimes(2);
  });
});
