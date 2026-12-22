import { ConflictException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import {
  ROW_LOCK_UPDATE,
  SINGLE_ROW_LIMIT,
  USER_OAUTH_ACCOUNTS_PROVIDER_USER_UNIQUE,
  USER_OAUTH_ACCOUNTS_USER_PROVIDER_UNIQUE,
} from '@/common/constants/database.constants';
import { getUniqueViolationConstraint } from '@/common/database/pg-errors';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import type { OAuthProvider } from '@/common/enums/oauth-provider.enum';
import { ROLE } from '@/common/enums/role.enum';
import type { Transaction } from '@/database/database.module';
import { oauthLinkRequests, userOauthAccounts } from '@/database/schema';
import type { NotificationsService } from '@/modules/notifications/services/notifications.service';
import type { PublishedNotification } from '@/modules/notifications/types/notifications.types';
import { buildOAuthSecurityNotificationInput } from '@/modules/notifications/utils/security-notification';
import type { UserWithRole } from '@/modules/users/types/users.types';
import {
  isActiveOAuthLinkMethod,
  OAUTH_LINK_ERROR_CODES,
  OAUTH_LINK_MESSAGES,
} from '../constants/oauth-link.constants';
import { isInvitedStaff } from './invited-staff';
import { assertValidPendingLinkRow, type ParsedPendingCookie } from './oauth-link-cookie';

export type OAuthLinkRequestRow = typeof oauthLinkRequests.$inferSelect;

export async function lockOAuthLinkRequestById(
  tx: Transaction,
  linkRequestId: number,
): Promise<OAuthLinkRequestRow | null> {
  const [row] = await tx
    .select()
    .from(oauthLinkRequests)
    .where(eq(oauthLinkRequests.linkRequestId, linkRequestId))
    .limit(SINGLE_ROW_LIMIT)
    .for(ROW_LOCK_UPDATE);
  return row ?? null;
}

export async function lockOAuthLinkRequestByTokenHash(
  tx: Transaction,
  tokenHash: string,
): Promise<OAuthLinkRequestRow | null> {
  const [row] = await tx
    .select()
    .from(oauthLinkRequests)
    .where(eq(oauthLinkRequests.tokenHash, tokenHash))
    .limit(SINGLE_ROW_LIMIT)
    .for(ROW_LOCK_UPDATE);
  return row ?? null;
}

export async function invalidateUserOAuthLinkRequests(
  tx: Transaction,
  userId: number,
  now = new Date(),
): Promise<void> {
  await tx
    .update(oauthLinkRequests)
    .set({ consumedAt: now })
    .where(and(eq(oauthLinkRequests.userId, userId), isNull(oauthLinkRequests.consumedAt)));
}

export function assertClientEligibleForOAuthLink(user: UserWithRole | null): UserWithRole {
  if (!user || user.deletedAt !== null || isInvitedStaff(user)) {
    throw new UnauthorizedException({
      code: OAUTH_LINK_ERROR_CODES.PENDING_NOT_FOUND,
      message: OAUTH_LINK_MESSAGES.PENDING_NOT_FOUND,
    });
  }
  if (user.isBlocked || user.roleName !== ROLE.CLIENT) {
    throw new ForbiddenException({
      code: OAUTH_LINK_ERROR_CODES.INELIGIBLE_ROLE,
      message: OAUTH_LINK_MESSAGES.INELIGIBLE_ROLE,
    });
  }
  return user;
}

export type LockedLinkAndUser =
  | { ok: true; row: OAuthLinkRequestRow; user: UserWithRole }
  | { ok: false; code: string; message: string };

export async function lockActiveLinkAndUserInTx(
  tx: Transaction,
  creds: ParsedPendingCookie,
  lockUser: (userId: number, tx: Transaction) => Promise<UserWithRole | null>,
): Promise<LockedLinkAndUser> {
  const row = assertValidPendingLinkRow(
    await lockOAuthLinkRequestByTokenHash(tx, creds.tokenHash),
    creds.browserBindingHash,
  );
  const consumeExpired = async (): Promise<LockedLinkAndUser> => {
    await tx
      .update(oauthLinkRequests)
      .set({ consumedAt: new Date() })
      .where(eq(oauthLinkRequests.linkRequestId, row.linkRequestId));
    return {
      ok: false,
      code: OAUTH_LINK_ERROR_CODES.PENDING_EXPIRED,
      message: OAUTH_LINK_MESSAGES.PENDING_EXPIRED,
    };
  };
  if (!isActiveOAuthLinkMethod(row.confirmationMethod)) return consumeExpired();
  const user = assertClientEligibleForOAuthLink(await lockUser(row.userId, tx));
  if (user.email !== row.sourceEmail) return consumeExpired();
  return { ok: true, row, user };
}

export async function insertOAuthAccountAndNotifyInTx(
  tx: Transaction,
  notifications: NotificationsService,
  params: {
    userId: number;
    provider: OAuthProvider;
    providerUserId: string;
    eventKeySuffix: string | number;
  },
): Promise<PublishedNotification[]> {
  try {
    await tx.insert(userOauthAccounts).values({
      userId: params.userId,
      provider: params.provider,
      providerUserId: params.providerUserId,
    });
  } catch (error) {
    const constraint = getUniqueViolationConstraint(error);
    if (constraint === USER_OAUTH_ACCOUNTS_PROVIDER_USER_UNIQUE) {
      throw new ConflictException({
        code: OAUTH_LINK_ERROR_CODES.PROVIDER_CONFLICT,
        message: OAUTH_LINK_MESSAGES.PROVIDER_CONFLICT,
      });
    }
    if (constraint === USER_OAUTH_ACCOUNTS_USER_PROVIDER_UNIQUE) {
      throw new ConflictException({
        code: OAUTH_LINK_ERROR_CODES.ALREADY_LINKED,
        message: OAUTH_LINK_MESSAGES.ALREADY_LINKED,
      });
    }
    throw error;
  }
  return notifications.createInTx(
    tx,
    buildOAuthSecurityNotificationInput(
      params.userId,
      NOTIFICATION_EVENT_TYPE.SECURITY_OAUTH_LINKED,
      params.provider,
      params.eventKeySuffix,
    ),
  );
}
