import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ROLE } from '@/common/enums/role.enum';
import { ENV_KEYS } from '@/config/env.constants';
import { UsersService } from '@/modules/users/services/users.service';
import type { AuthenticatedRequest, IssuedAccessTokenPayload } from '../types/auth.types';
import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy.validate', () => {
  const findById = jest.fn();
  const config = {
    getOrThrow: (key: string) =>
      key === ENV_KEYS.JWT_ACCESS_SECRET ? 'unit-test-jwt-secret-long-enough-32' : '',
  } as unknown as ConfigService;
  const strategy = new JwtStrategy(config, { findById } as unknown as UsersService);

  beforeEach(() => {
    findById.mockReset();
  });

  it.each(['0', '-5', '1.5', 'not-a-number', ''])(
    'should reject non-positive or non-integer subject %j without querying database',
    async (sub) => {
      const request = {} as AuthenticatedRequest;
      const payload = {
        sub,
        role: ROLE.CLIENT,
        iat: 1,
        exp: 9999999999,
      } as IssuedAccessTokenPayload;

      await expect(strategy.validate(request, payload)).rejects.toThrow(UnauthorizedException);
      expect(findById).not.toHaveBeenCalled();
    },
  );
});
