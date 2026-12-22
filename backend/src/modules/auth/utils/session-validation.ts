import { and, eq, exists, gt, isNull } from 'drizzle-orm';
import { SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import type { Database } from '@/database/database.module';
import { refreshTokens, roles, userAvatars, users } from '@/database/schema';
import type { UserWithRole } from '@/modules/users/types/users.types';
import type { IssuedAccessTokenPayload } from '../types/auth.types';
import { hashOpaqueToken } from './opaque-token';
import { isIssuedBeforeCutoff } from './session-cutoff';

export type ValidatedAccessSession = {
  user: UserWithRole;
  sessionId: string;
  sessionKey: string;
};

export async function validateActiveSessionState(
  db: Database,
  userId: number,
  sessionId: string,
  issuedAt: number | undefined,
  now: Date = new Date(),
): Promise<ValidatedAccessSession | null> {
  const activeRefreshSession = db
    .select({ tokenId: refreshTokens.tokenId })
    .from(refreshTokens)
    .where(
      and(
        eq(refreshTokens.userId, userId),
        eq(refreshTokens.sessionId, sessionId),
        isNull(refreshTokens.revokedAt),
        gt(refreshTokens.expiresAt, now),
      ),
    );

  const [row] = await db
    .select({ user: users, roleName: roles.name, avatarUpdatedAt: userAvatars.updatedAt })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.roleId))
    .leftJoin(userAvatars, eq(userAvatars.userId, users.userId))
    .where(
      and(
        eq(users.userId, userId),
        isNull(users.deletedAt),
        eq(users.isBlocked, false),
        exists(activeRefreshSession),
      ),
    )
    .limit(SINGLE_ROW_LIMIT);

  if (!row || isIssuedBeforeCutoff(issuedAt, row.user.sessionsValidAfter)) {
    return null;
  }

  const user: UserWithRole = {
    ...row.user,
    roleName: row.roleName,
    avatarUpdatedAt: row.avatarUpdatedAt ?? null,
  };

  return { user, sessionId, sessionKey: hashOpaqueToken(sessionId) };
}

export async function validateAccessTokenSession(
  db: Database,
  payload: IssuedAccessTokenPayload,
): Promise<ValidatedAccessSession | null> {
  const userId = Number(payload.sub);
  const sessionId = typeof payload.sid === 'string' && payload.sid.length > 0 ? payload.sid : null;

  if (!Number.isInteger(userId) || userId <= 0 || sessionId === null) {
    return null;
  }

  return validateActiveSessionState(db, userId, sessionId, payload.iat);
}
