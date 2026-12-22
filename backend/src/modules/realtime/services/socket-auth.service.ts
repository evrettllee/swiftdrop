import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { MS_PER_SECOND } from '@/common/constants/time.constants';
import { describeError } from '@/common/utils/describe-error';
import { ENV_KEYS } from '@/config/env.constants';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { ACCESS_COOKIE_NAME, JWT_ALGORITHMS } from '@/modules/auth/constants/tokens.constants';
import { toAuthUser } from '@/modules/auth/mappers/auth-user.mapper';
import type { IssuedAccessTokenPayload } from '@/modules/auth/types/auth.types';
import {
  validateAccessTokenSession,
  validateActiveSessionState,
} from '@/modules/auth/utils/session-validation';
import { UsersService } from '@/modules/users/services/users.service';
import type { SocketSession } from '../types/realtime.types';
import { parseCookieHeader } from '../utils/cookie-header';

type VerifiedPayload = IssuedAccessTokenPayload & { exp: number };
type PendingSession = { userId: number; sessionId: string; issuedAt: number | undefined };

@Injectable()
export class SocketAuthService {
  private readonly logger = new Logger(SocketAuthService.name);
  private readonly secret: string;
  private readonly pendingSessions = new WeakMap<object, PendingSession>();

  constructor(
    private readonly jwt: JwtService,
    private readonly users: UsersService,
    config: ConfigService,
    @Inject(DRIZZLE) private readonly db: Database,
  ) {
    this.secret = config.getOrThrow<string>(ENV_KEYS.JWT_ACCESS_SECRET);
  }

  async authenticate(cookieHeader: string | undefined): Promise<SocketSession | null> {
    const token = parseCookieHeader(cookieHeader)[ACCESS_COOKIE_NAME];
    let session: SocketSession | null = null;

    if (token) {
      try {
        const payload = await this.jwt.verifyAsync<VerifiedPayload>(token, {
          secret: this.secret,
          algorithms: [...JWT_ALGORITHMS],
        });
        const validated = await validateAccessTokenSession(this.db, this.users, payload);

        if (validated) {
          session = {
            user: toAuthUser(validated.user, validated.user.roleName),
            expiresAtMs: payload.exp * MS_PER_SECOND,
            sessionId: validated.sessionId,
            sessionKey: validated.sessionKey,
            issuedAt: payload.iat,
          };
        }
      } catch (error) {
        this.logger.debug(`Socket token rejected: ${describeError(error)}`);
      }
    }

    return session;
  }

  rememberPendingSession(socket: object, session: SocketSession): void {
    this.pendingSessions.set(socket, {
      userId: session.user.userId,
      sessionId: session.sessionId,
      issuedAt: session.issuedAt,
    });
  }

  async verifyAndClearPendingSession(socket: object): Promise<boolean> {
    const pending = this.pendingSessions.get(socket);
    this.pendingSessions.delete(socket);

    if (!pending) {
      return false;
    }

    const validated = await validateActiveSessionState(
      this.db,
      this.users,
      pending.userId,
      pending.sessionId,
      pending.issuedAt,
    );

    return validated !== null;
  }
}
