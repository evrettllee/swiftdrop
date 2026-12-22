import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import type { Request } from 'express';
import { Strategy } from 'passport-jwt';
import { ENV_KEYS } from '@/config/env.constants';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { UsersService } from '@/modules/users/services/users.service';
import { AUTH_ERROR_MESSAGES, JWT_STRATEGY_NAME } from '../constants/access.constants';
import { ACCESS_COOKIE_NAME, JWT_ALGORITHMS } from '../constants/tokens.constants';
import { toAuthUser } from '../mappers/auth-user.mapper';
import type { AuthenticatedRequest, AuthUser, IssuedAccessTokenPayload } from '../types/auth.types';
import { readCookie } from '../utils/request-cookies';
import { validateAccessTokenSession } from '../utils/session-validation';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, JWT_STRATEGY_NAME) {
  constructor(
    config: ConfigService,
    private readonly usersService: UsersService,
    @Inject(DRIZZLE) private readonly db: Database,
  ) {
    super({
      jwtFromRequest: (request: Request) => readCookie(request, ACCESS_COOKIE_NAME) ?? null,
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>(ENV_KEYS.JWT_ACCESS_SECRET),
      algorithms: [...JWT_ALGORITHMS],
      passReqToCallback: true,
    });
  }

  async validate(
    request: AuthenticatedRequest,
    payload: IssuedAccessTokenPayload,
  ): Promise<AuthUser> {
    const validated = await validateAccessTokenSession(this.db, this.usersService, payload);

    if (!validated) {
      throw new UnauthorizedException(AUTH_ERROR_MESSAGES.INVALID_SESSION);
    }

    request.authSessionId = validated.sessionId;

    return toAuthUser(validated.user, validated.user.roleName);
  }
}
