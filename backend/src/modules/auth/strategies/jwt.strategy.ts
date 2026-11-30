import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import type { Request } from 'express';
import { Strategy } from 'passport-jwt';
import { ENV_KEYS } from '@/config/env.constants';
import { UsersService } from '@/modules/users/services/users.service';
import { AUTH_ERROR_MESSAGES, JWT_STRATEGY_NAME } from '../constants/access.constants';
import { ACCESS_COOKIE_NAME } from '../constants/tokens.constants';
import { toAuthUser } from '../mappers/auth-user.mapper';
import type { AuthenticatedRequest, AuthUser, IssuedAccessTokenPayload } from '../types/auth.types';
import { readCookie } from '../utils/request-cookies';
import { isIssuedBeforeCutoff } from '../utils/session-cutoff';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, JWT_STRATEGY_NAME) {
  constructor(
    config: ConfigService,
    private readonly usersService: UsersService,
  ) {
    super({
      // passport-jwt treats null as "no token", so the missing cookie is reported as null.
      jwtFromRequest: (request: Request) => readCookie(request, ACCESS_COOKIE_NAME) ?? null,
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>(ENV_KEYS.JWT_ACCESS_SECRET),
      passReqToCallback: true,
    });
  }

  // Reads the user on every request, so blocking or deleting an account takes effect immediately.
  async validate(
    request: AuthenticatedRequest,
    payload: IssuedAccessTokenPayload,
  ): Promise<AuthUser> {
    const userId = Number(payload.sub);

    if (!Number.isInteger(userId) || userId <= 0) {
      throw new UnauthorizedException(AUTH_ERROR_MESSAGES.INVALID_SESSION);
    }

    const user = await this.usersService.findById(userId);

    if (!user || user.isBlocked || isIssuedBeforeCutoff(payload.iat, user.sessionsValidAfter)) {
      throw new UnauthorizedException(AUTH_ERROR_MESSAGES.INVALID_SESSION);
    }

    request.authSessionId =
      typeof payload.sid === 'string' && payload.sid.length > 0 ? payload.sid : undefined;

    return toAuthUser(user, user.roleName);
  }
}
