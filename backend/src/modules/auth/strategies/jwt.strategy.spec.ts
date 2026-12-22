import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ROLE } from '@/common/enums/role.enum';
import { ENV_KEYS } from '@/config/env.constants';
import type { Database } from '@/database/database.module';
import { UsersService } from '@/modules/users/services/users.service';
import type { AuthenticatedRequest, IssuedAccessTokenPayload } from '../types/auth.types';
import { JwtStrategy } from './jwt.strategy';

function fakeDbWithActiveSession(active: boolean): Database {
  const limit = jest.fn().mockResolvedValue(active ? [{ tokenId: 1 }] : []);
  const where = jest.fn(() => ({ limit }));
  const from = jest.fn(() => ({ where }));
  const select = jest.fn(() => ({ from }));
  return { select } as unknown as Database;
}

describe('JwtStrategy.validate', () => {
  const findById = jest.fn();
  const config = {
    getOrThrow: (key: string) =>
      key === ENV_KEYS.JWT_ACCESS_SECRET ? 'unit-test-jwt-secret-long-enough-32' : '',
  } as unknown as ConfigService;

  beforeEach(() => {
    findById.mockReset();
  });

  it.each(['0', '-5', '1.5', 'not-a-number', ''])(
    'should reject non-positive or non-integer subject %j without querying database',
    async (sub) => {
      const strategy = new JwtStrategy(
        config,
        { findById } as unknown as UsersService,
        fakeDbWithActiveSession(true),
      );
      const request = {} as AuthenticatedRequest;
      const payload = {
        sub,
        role: ROLE.CLIENT,
        sid: 'session-1',
        iat: 1,
        exp: 9999999999,
      } as IssuedAccessTokenPayload;

      await expect(strategy.validate(request, payload)).rejects.toThrow(UnauthorizedException);
      expect(findById).not.toHaveBeenCalled();
    },
  );

  it('should reject legacy access tokens without sid', async () => {
    const strategy = new JwtStrategy(
      config,
      { findById } as unknown as UsersService,
      fakeDbWithActiveSession(true),
    );
    const request = {} as AuthenticatedRequest;
    const payload = {
      sub: '7',
      role: ROLE.CLIENT,
      iat: 1,
      exp: 9999999999,
    } as IssuedAccessTokenPayload;

    await expect(strategy.validate(request, payload)).rejects.toThrow(UnauthorizedException);
    expect(findById).not.toHaveBeenCalled();
  });

  it('should reject revoked sessions when no active refresh token row exists', async () => {
    findById.mockResolvedValue({
      userId: 7,
      email: 'u@example.com',
      firstName: 'Иван',
      lastName: 'Иванов',
      phone: null,
      roleName: ROLE.CLIENT,
      isBlocked: false,
      sessionsValidAfter: null,
      avatarKey: null,
      emailVerifiedAt: new Date(),
    });
    const strategy = new JwtStrategy(
      config,
      { findById } as unknown as UsersService,
      fakeDbWithActiveSession(false),
    );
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
});
