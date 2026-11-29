import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { and, eq, gt, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { MS_PER_SECOND } from '@/common/constants/time.constants';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { refreshTokens, users } from '@/database/schema';
import {
  ACCESS_TOKEN_TTL_SECONDS,
  MIN_ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_TOKEN_BYTES,
  REFRESH_TOKEN_TTL_MS,
} from '../constants/tokens.constants';
import type { AccessTokenPayload, IssuedAccessTokenPayload } from '../types/auth.types';
import { generateOpaqueToken, hashOpaqueToken } from '../utils/opaque-token';
import {
  findRecentlyRotatedRefreshOwner,
  findRefreshTokenOwner,
  findReusedRevokedRefreshOwner,
  invalidateSessionAuthorizations,
  type RefreshSessionOwner,
} from '../utils/refresh-token-queries';

@Injectable()
export class TokensService {
  constructor(
    private readonly jwtService: JwtService,
    @Inject(DRIZZLE) private readonly db: Database,
  ) {}

  async verifyAccessToken(token: string): Promise<IssuedAccessTokenPayload | null> {
    try {
      return await this.jwtService.verifyAsync<IssuedAccessTokenPayload>(token);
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

    const remainingSeconds = nowSeconds + ACCESS_TOKEN_TTL_SECONDS - cutoffSeconds;
    const expiresIn = Math.max(MIN_ACCESS_TOKEN_TTL_SECONDS, remainingSeconds);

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

  async findRefreshTokenUserId(
    token: string,
    executor: Database | Transaction = this.db,
  ): Promise<number | null> {
    const owner = await findRefreshTokenOwner(executor, hashOpaqueToken(token));

    return owner?.userId ?? null;
  }

  async consumeRefreshToken(
    token: string,
    executor: Database | Transaction = this.db,
  ): Promise<RefreshSessionOwner | null> {
    const tokenHash = hashOpaqueToken(token);
    const now = new Date();

    const [consumed] = await executor
      .update(refreshTokens)
      .set({ revokedAt: now, rotatedAt: now })
      .where(
        and(
          eq(refreshTokens.tokenHash, tokenHash),
          isNull(refreshTokens.revokedAt),
          gt(refreshTokens.expiresAt, now),
        ),
      )
      .returning({ userId: refreshTokens.userId, sessionId: refreshTokens.sessionId });
    let owner: RefreshSessionOwner | null = consumed ?? null;

    if (owner === null) {
      owner = await findRecentlyRotatedRefreshOwner(executor, tokenHash, now);
    }

    if (owner === null) {
      const reusedOwner = await findReusedRevokedRefreshOwner(executor, tokenHash);
      if (reusedOwner !== null) {
        await this.revokeAllForUser(reusedOwner, executor);
      }
    }

    return owner;
  }

  async revokeRefreshToken(token: string): Promise<void> {
    const [revoked] = await this.db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(
        and(eq(refreshTokens.tokenHash, hashOpaqueToken(token)), isNull(refreshTokens.revokedAt)),
      )
      .returning({ userId: refreshTokens.userId });

    if (revoked) {
      await this.db
        .update(refreshTokens)
        .set({ rotatedAt: null })
        .where(and(eq(refreshTokens.userId, revoked.userId), isNotNull(refreshTokens.rotatedAt)));
    }
  }

  async endAllSessions(userId: number, executor: Database | Transaction = this.db): Promise<Date> {
    const now = new Date();
    await this.revokeAllForUser(userId, executor);
    await invalidateSessionAuthorizations(executor, userId, now);

    const [updated] = await executor
      .update(users)
      .set({
        sessionsValidAfter: sql`GREATEST(date_trunc('second', clock_timestamp()), COALESCE(date_trunc('second', ${users.sessionsValidAfter}), '-infinity'::timestamptz)) + interval '1 second'`,
      })
      .where(eq(users.userId, userId))
      .returning({ sessionsValidAfter: users.sessionsValidAfter });

    return updated?.sessionsValidAfter ?? now;
  }

  async revokeAllForUser(
    userId: number,
    executor: Database | Transaction = this.db,
  ): Promise<void> {
    await executor
      .update(refreshTokens)
      .set({ revokedAt: sql`coalesce(${refreshTokens.revokedAt}, ${new Date()})`, rotatedAt: null })
      .where(
        and(
          eq(refreshTokens.userId, userId),
          or(isNull(refreshTokens.revokedAt), isNotNull(refreshTokens.rotatedAt)),
        ),
      );
  }
}
