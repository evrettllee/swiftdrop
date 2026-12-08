import { and, eq, gt, inArray, isNotNull, isNull, ne, or, sql, type SQL } from 'drizzle-orm';
import {
  ROW_LOCK_NO_KEY_UPDATE,
  ROW_LOCK_UPDATE,
  SINGLE_ROW_LIMIT,
} from '@/common/constants/database.constants';
import type { RoleName } from '@/common/enums/role.enum';
import { TOKEN_KIND, type TokenKind } from '@/common/enums/token-kind.enum';
import type { Database, Transaction } from '@/database/database.module';
import { passwordResetTokens, roles, userAvatars, users } from '@/database/schema';
import type { User, UserWithRole } from '@/modules/users/types/users.types';
import { PASSWORD_LINK_ROLES } from '../constants/password-links.constants';
import { isInvitedStaff } from './invited-staff';
import { hashOpaqueToken } from './opaque-token';

const NOW = sql`now()`;
const ALLOWED_ROLES = new Set<string>(PASSWORD_LINK_ROLES);

export function buildUsablePasswordLinkFilter(token: string): SQL | undefined {
  return and(
    eq(passwordResetTokens.tokenHash, hashOpaqueToken(token)),
    isNull(passwordResetTokens.usedAt),
    gt(passwordResetTokens.expiresAt, NOW),
    isNull(users.deletedAt),
    eq(users.isBlocked, false),
    inArray(roles.name, PASSWORD_LINK_ROLES),
    or(isNull(passwordResetTokens.targetEmail), eq(passwordResetTokens.targetEmail, users.email)),
    or(
      ne(passwordResetTokens.kind, TOKEN_KIND.RECOVERY),
      and(
        isNotNull(passwordResetTokens.targetEmail),
        isNotNull(users.emailVerifiedAt),
        eq(passwordResetTokens.targetEmail, users.email),
      ),
    ),
  );
}

export function isEligiblePasswordLinkUser(user: User, roleName: RoleName): boolean {
  return user.deletedAt === null && !user.isBlocked && ALLOWED_ROLES.has(roleName);
}

export function isPasswordTokenBoundToUser(
  token: { kind: TokenKind; targetEmail: string | null },
  user: Pick<User, 'email' | 'emailVerifiedAt' | 'passwordHash' | 'lastLoginAt' | 'deletedAt'>,
  roleName: RoleName,
): boolean {
  if (token.targetEmail !== null && token.targetEmail !== user.email) {
    return false;
  }

  if (token.kind !== TOKEN_KIND.RECOVERY) {
    return true;
  }

  return (
    token.targetEmail === user.email &&
    user.emailVerifiedAt !== null &&
    !isInvitedStaff({ ...user, roleName } as UserWithRole)
  );
}

export async function findActivePasswordLinkRow(db: Database, token: string) {
  const [row] = await db
    .select({
      kind: passwordResetTokens.kind,
      firstName: users.firstName,
      email: users.email,
      role: roles.name,
      passwordHash: users.passwordHash,
      lastLoginAt: users.lastLoginAt,
      deletedAt: users.deletedAt,
    })
    .from(passwordResetTokens)
    .innerJoin(users, eq(users.userId, passwordResetTokens.userId))
    .innerJoin(roles, eq(roles.roleId, users.roleId))
    .where(buildUsablePasswordLinkFilter(token))
    .limit(SINGLE_ROW_LIMIT);

  return row;
}

export async function lockPasswordLinkUser(tx: Transaction, tokenHash: string) {
  const [candidate] = await tx
    .select({ userId: passwordResetTokens.userId })
    .from(passwordResetTokens)
    .where(eq(passwordResetTokens.tokenHash, tokenHash))
    .limit(SINGLE_ROW_LIMIT);

  if (!candidate) {
    return null;
  }

  const [locked] = await tx
    .select({ user: users, roleName: roles.name, avatarUpdatedAt: userAvatars.updatedAt })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.roleId))
    .leftJoin(userAvatars, eq(userAvatars.userId, users.userId))
    .where(eq(users.userId, candidate.userId))
    .limit(SINGLE_ROW_LIMIT)
    .for(ROW_LOCK_UPDATE, { of: users });

  return locked && isEligiblePasswordLinkUser(locked.user, locked.roleName) ? locked : null;
}

export async function lockActivePasswordToken(
  tx: Transaction,
  tokenHash: string,
  user: User,
  roleName: RoleName,
): Promise<{ resetTokenId: number; kind: TokenKind } | null> {
  const [active] = await tx
    .select({
      resetTokenId: passwordResetTokens.resetTokenId,
      kind: passwordResetTokens.kind,
      targetEmail: passwordResetTokens.targetEmail,
    })
    .from(passwordResetTokens)
    .where(
      and(
        eq(passwordResetTokens.tokenHash, tokenHash),
        eq(passwordResetTokens.userId, user.userId),
        isNull(passwordResetTokens.usedAt),
        gt(passwordResetTokens.expiresAt, NOW),
      ),
    )
    .limit(SINGLE_ROW_LIMIT)
    .for(ROW_LOCK_UPDATE, { of: passwordResetTokens });

  return active !== undefined && isPasswordTokenBoundToUser(active, user, roleName)
    ? { resetTokenId: active.resetTokenId, kind: active.kind }
    : null;
}

export async function lockRecoveryCandidateByEmail(
  tx: Transaction,
  email: string,
): Promise<UserWithRole | undefined> {
  const [row] = await tx
    .select({ user: users, roleName: roles.name })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.roleId))
    .where(and(eq(users.email, email), isNull(users.deletedAt)))
    .limit(SINGLE_ROW_LIMIT)
    .for(ROW_LOCK_NO_KEY_UPDATE, { of: users });

  return row ? { ...row.user, roleName: row.roleName } : undefined;
}
