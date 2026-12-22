import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { MS_PER_SECOND } from '@/common/constants/time.constants';
import type { RoleName } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { refreshTokens } from '@/database/schema';
import type { UserWithAvatar } from '@/modules/users/types/users.types';
import {
  ACCESS_TOKEN_TTL_SECONDS,
  JWT_ALGORITHMS,
  MIN_ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_TOKEN_BYTES,
  REFRESH_TOKEN_TTL_MS,
  SESSION_ID_BYTES,
} from '../constants/tokens.constants';
import { toAuthUser } from '../mappers/auth-user.mapper';
import type { AccessTokenPayload, AuthResult, IssuedAccessTokenPayload } from '../types/auth.types';
import { generateOpaqueToken, hashOpaqueToken } from '../utils/opaque-token';
import {
  consumeActiveRefreshToken,
  consumeRecentlyRotatedRefreshOwner,
  deleteUserRefreshTokens,
  findRefreshTokenOwner,
  findReusedRevokedRefreshOwner,
  lockUserForSessionChange,
  revokeRefreshSession,
  revokeUserRefreshTokens,
  type RefreshSessionOwner,
} from '../utils/refresh-token-queries';
import {
  advanceSessionsValidAfter,
  invalidateReauthTokensForSession,
  invalidateSessionAuthorizations,
} from '../utils/session-authorization-queries';

export type ConsumeRefreshTokenResult = {
  owner: RefreshSessionOwner | null;
  revokedAllForUserId: number | null;
};

@Injectable()
export class TokensService {
  constructor(
    private readonly jwtService: JwtService,
    @Inject(DRIZZLE) private readonly db: Database,
  ) {}

  async verifyAccessToken(token: string): Promise<IssuedAccessTokenPayload | null> {
    try {
      return await this.jwtService.verifyAsync<IssuedAccessTokenPayload>(token, {
        algorithms: [...JWT_ALGORITHMS],
      });
    } catch {
      return null;
    }
  }

  async signAccessToken(
    payload: AccessTokenPayload,
    sessionsValidAfter: Date | null = null,
  ): Promise<string> {
    if (sessionsValidAfter === null) {
      return this.jwtService.signAsync(payload);
    }

    const cutoffSeconds = Math.floor(sessionsValidAfter.getTime() / MS_PER_SECOND);
    const nowSeconds = Math.floor(Date.now() / MS_PER_SECOND);

    if (cutoffSeconds <= nowSeconds) {
      return this.jwtService.signAsync(payload);
    }

    const expiresIn = Math.max(
      MIN_ACCESS_TOKEN_TTL_SECONDS,
      nowSeconds + ACCESS_TOKEN_TTL_SECONDS - cutoffSeconds,
    );

    return this.jwtService.signAsync({ ...payload, iat: cutoffSeconds }, { expiresIn });
  }

  async createRefreshToken(
    userId: number,
    executor: Database | Transaction = this.db,
    sessionId?: string,
  ): Promise<string> {
    const token = generateOpaqueToken(REFRESH_TOKEN_BYTES);

    await executor.insert(refreshTokens).values({
      userId,
      tokenHash: hashOpaqueToken(token),
      sessionId: sessionId ?? null,
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    });

    return token;
  }

  async issueSessionTokens(
    user: UserWithAvatar,
    role: RoleName,
    executor: Database | Transaction = this.db,
    existingSessionId?: string,
  ): Promise<AuthResult> {
    const sid = existingSessionId ?? generateOpaqueToken(SESSION_ID_BYTES);
    const accessToken = await this.signAccessToken(
      { sub: String(user.userId), role, sid },
      user.sessionsValidAfter,
    );
    const refreshToken = await this.createRefreshToken(user.userId, executor, sid);

    return { user: toAuthUser(user, role), accessToken, refreshToken };
  }

  async findRefreshTokenUserId(
    token: string,
    executor: Database | Transaction = this.db,
  ): Promise<number | null> {
    return (await findRefreshTokenOwner(executor, hashOpaqueToken(token)))?.userId ?? null;
  }

  async consumeRefreshToken(
    token: string,
    executor: Database | Transaction = this.db,
  ): Promise<ConsumeRefreshTokenResult> {
    const tokenHash = hashOpaqueToken(token);
    const now = new Date();
    const owner =
      (await consumeActiveRefreshToken(executor, tokenHash, now)) ??
      (await consumeRecentlyRotatedRefreshOwner(executor, tokenHash, now));

    if (owner !== null) {
      return { owner, revokedAllForUserId: null };
    }

    const reusedOwner = await findReusedRevokedRefreshOwner(executor, tokenHash);
    if (reusedOwner !== null) {
      await this.endAllSessions(reusedOwner, executor);
      return { owner: null, revokedAllForUserId: reusedOwner };
    }

    return { owner: null, revokedAllForUserId: null };
  }

  async revokeRefreshToken(token: string): Promise<string | null> {
    const tokenHash = hashOpaqueToken(token);
    const now = new Date();
    return this.db.transaction(async (tx) => {
      const owner = await findRefreshTokenOwner(tx, tokenHash);
      if (!owner) return null;
      await lockUserForSessionChange(tx, owner.userId);
      await revokeRefreshSession(tx, tokenHash, owner, now);
      if (!owner.sessionId) return null;
      const sessionKey = hashOpaqueToken(owner.sessionId);
      await invalidateReauthTokensForSession(tx, owner.userId, sessionKey, now);
      return sessionKey;
    });
  }

  async endAllSessions(userId: number, executor: Database | Transaction = this.db): Promise<Date> {
    const now = new Date();
    await deleteUserRefreshTokens(executor, userId);
    await invalidateSessionAuthorizations(executor, userId, now);

    return (await advanceSessionsValidAfter(executor, userId)) ?? now;
  }

  revokeAllForUser(userId: number, executor: Database | Transaction = this.db): Promise<void> {
    return revokeUserRefreshTokens(executor, userId, new Date());
  }
}
