import type { Database } from '@/database/database.module';
import type { UsersService } from '@/modules/users/services/users.service';
import type { UserWithRole } from '@/modules/users/types/users.types';
import type { IssuedAccessTokenPayload } from '../types/auth.types';
import { hashOpaqueToken } from './opaque-token';
import { hasActiveRefreshSession } from './refresh-token-queries';
import { isIssuedBeforeCutoff } from './session-cutoff';

export type ValidatedAccessSession = {
  user: UserWithRole;
  sessionId: string;
  sessionKey: string;
};

export async function validateActiveSessionState(
  db: Database,
  usersService: UsersService,
  userId: number,
  sessionId: string,
  issuedAt: number | undefined,
): Promise<ValidatedAccessSession | null> {
  const user = await usersService.findById(userId);

  if (!user || user.isBlocked || isIssuedBeforeCutoff(issuedAt, user.sessionsValidAfter)) {
    return null;
  }

  const isActive = await hasActiveRefreshSession(db, userId, sessionId);

  return isActive ? { user, sessionId, sessionKey: hashOpaqueToken(sessionId) } : null;
}

export async function validateAccessTokenSession(
  db: Database,
  usersService: UsersService,
  payload: IssuedAccessTokenPayload,
): Promise<ValidatedAccessSession | null> {
  const userId = Number(payload.sub);
  const sessionId = typeof payload.sid === 'string' && payload.sid.length > 0 ? payload.sid : null;

  if (!Number.isInteger(userId) || userId <= 0 || sessionId === null) {
    return null;
  }

  return validateActiveSessionState(db, usersService, userId, sessionId, payload.iat);
}
