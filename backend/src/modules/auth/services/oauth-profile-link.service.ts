import { Inject, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { MS_PER_SECOND } from '@/common/constants/time.constants';
import { ROLE } from '@/common/enums/role.enum';
import { ENV_KEYS } from '@/config/env.constants';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { NotificationsService } from '@/modules/notifications/services/notifications.service';
import { UsersService } from '@/modules/users/services/users.service';
import {
  OAUTH_LINK_ERROR_CODES,
  OAUTH_LINK_INIT_COOKIE_NAME,
  OAUTH_LINK_INIT_TTL_MS,
  OAUTH_LINK_LOG_MESSAGES as LOG,
  OAUTH_LINK_MESSAGES,
} from '../constants/oauth-link.constants';
import { ACCESS_COOKIE_NAME } from '../constants/tokens.constants';
import type { AccessTokenPayload, OAuthProfile } from '../types/auth.types';
import {
  assertClientEligibleForOAuthLink,
  insertOAuthAccountAndNotifyInTx,
} from '../utils/oauth-link-transactions';
import { hashOpaqueToken } from '../utils/opaque-token';
import { readCookie } from '../utils/request-cookies';
import { isIssuedBeforeCutoff } from '../utils/session-cutoff';

@Injectable()
export class OAuthProfileLinkService {
  private readonly logger = new Logger(OAuthProfileLinkService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly usersService: UsersService,
    private readonly notifications: NotificationsService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async verifyActiveLinkSession(
    request: Request,
    expectedUserId: number,
    expectedSessionHash: string,
    jwtSecret: string,
  ): Promise<boolean> {
    const token = readCookie(request, ACCESS_COOKIE_NAME);
    if (!token) return false;
    try {
      const payload = await this.jwtService.verifyAsync<AccessTokenPayload & { iat?: number }>(
        token,
        { secret: jwtSecret },
      );
      if (
        Number(payload.sub) !== expectedUserId ||
        !payload.sid ||
        hashOpaqueToken(payload.sid) !== expectedSessionHash
      ) {
        return false;
      }
      const user = await this.usersService.findById(expectedUserId);
      return Boolean(
        user &&
        !user.isBlocked &&
        user.roleName === ROLE.CLIENT &&
        !isIssuedBeforeCutoff(payload.iat, user.sessionsValidAfter),
      );
    } catch {
      return false;
    }
  }

  issueLinkInitToken(provider: string, userId: number, sessionId: string): string {
    const secret = this.config.getOrThrow<string>(ENV_KEYS.JWT_ACCESS_SECRET);
    return this.jwtService.sign(
      {
        purpose: OAUTH_LINK_INIT_COOKIE_NAME,
        provider,
        sub: String(userId),
        sidHash: hashOpaqueToken(sessionId),
      },
      { secret, expiresIn: Math.floor(OAUTH_LINK_INIT_TTL_MS / MS_PER_SECOND) },
    );
  }

  async assertValidLinkInitToken(
    rawToken: string | undefined,
    provider: string,
    userId: number | undefined,
    sessionId: string | undefined,
  ): Promise<void> {
    if (!rawToken || !userId || !sessionId) {
      throw new UnauthorizedException({
        code: OAUTH_LINK_ERROR_CODES.SESSION_MISMATCH,
        message: OAUTH_LINK_MESSAGES.SESSION_MISMATCH,
      });
    }
    const secret = this.config.getOrThrow<string>(ENV_KEYS.JWT_ACCESS_SECRET);
    try {
      const payload = await this.jwtService.verifyAsync<{
        purpose?: string;
        provider?: string;
        sub?: string;
        sidHash?: string;
      }>(rawToken, { secret });
      if (
        payload.purpose !== OAUTH_LINK_INIT_COOKIE_NAME ||
        payload.provider !== provider ||
        Number(payload.sub) !== userId ||
        payload.sidHash !== hashOpaqueToken(sessionId)
      ) {
        throw new Error('Link init mismatch');
      }
    } catch {
      throw new UnauthorizedException({
        code: OAUTH_LINK_ERROR_CODES.SESSION_MISMATCH,
        message: OAUTH_LINK_MESSAGES.SESSION_MISMATCH,
      });
    }
  }

  async completeProfileLink(userId: number, profile: OAuthProfile): Promise<void> {
    const notifications = await this.db.transaction(async (tx) => {
      const user = assertClientEligibleForOAuthLink(
        await this.usersService.lockActiveById(userId, tx),
      );
      return insertOAuthAccountAndNotifyInTx(tx, this.notifications, {
        userId: user.userId,
        provider: profile.provider,
        providerUserId: profile.providerUserId,
        eventKeySuffix: `profile:${user.userId}:${Date.now()}`,
      });
    });
    this.notifications.publish(notifications);
    this.logger.log(`${LOG.PROFILE_LINKED}: user ${userId}, ${profile.provider}`);
  }
}
