import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import type { Transaction } from '@/database/database.module';
import { users } from '@/database/schema';
import type { PasswordLinksService } from '@/modules/auth/services/password-links.service';
import type { PasswordService } from '@/modules/auth/services/password.service';
import type { TokensService } from '@/modules/auth/services/tokens.service';
import { invalidateUserOAuthLinkRequests } from '@/modules/auth/utils/oauth-link-transactions';
import type { AuthResult } from '@/modules/auth/types/auth.types';
import type { AuthService } from '@/modules/auth/services/auth.service';
import type { NotificationsService } from '@/modules/notifications/services/notifications.service';
import type { PublishedNotification } from '@/modules/notifications/types/notifications.types';
import { buildSecurityNotificationInput } from '@/modules/notifications/utils/security-notification';
import { PROFILE_MESSAGES } from '../constants/profile.constants';
import type { ChangePasswordDto } from '../dto/profile-security.dto';
import type { ProfileUserRecord } from '../types/profile.types';
import { lockActiveProfileUser } from './profile-queries';

export async function applyNewPasswordInTx(
  tx: Transaction,
  deps: {
    passwordService: PasswordService;
    passwordLinks: PasswordLinksService;
    tokensService: TokensService;
  },
  user: ProfileUserRecord,
  rawPassword: string,
): Promise<ProfileUserRecord> {
  const passwordHash = await deps.passwordService.hash(rawPassword);
  const [updated] = await tx
    .update(users)
    .set({ passwordHash })
    .where(eq(users.userId, user.userId))
    .returning();
  await deps.passwordLinks.invalidateAll(tx, user.userId);
  await invalidateUserOAuthLinkRequests(tx, user.userId);
  const sessionsValidAfter = await deps.tokensService.endAllSessions(user.userId, tx);

  return {
    ...updated,
    roleName: user.roleName,
    sessionsValidAfter,
    avatarUpdatedAt: user.avatarUpdatedAt ?? null,
  };
}

export async function issuePasswordSessionWithNotificationInTx(
  tx: Transaction,
  deps: {
    passwordService: PasswordService;
    passwordLinks: PasswordLinksService;
    tokensService: TokensService;
    authService: AuthService;
    notifications: NotificationsService;
  },
  user: ProfileUserRecord,
  rawPassword: string,
  eventType:
    | typeof NOTIFICATION_EVENT_TYPE.SECURITY_PASSWORD_CHANGED
    | typeof NOTIFICATION_EVENT_TYPE.SECURITY_INITIAL_PASSWORD_SET,
): Promise<{
  updated: ProfileUserRecord;
  session: AuthResult;
  pendingNotifications: PublishedNotification[];
}> {
  const updated = await applyNewPasswordInTx(tx, deps, user, rawPassword);
  const session = await deps.authService.issueFreshSession(updated, user.roleName, tx);
  const pendingNotifications = await deps.notifications.createInTx(
    tx,
    buildSecurityNotificationInput(user.userId, eventType),
  );

  return { updated, session, pendingNotifications };
}

export async function revokeOtherSessionsWithNotificationInTx(
  tx: Transaction,
  deps: {
    tokensService: TokensService;
    authService: AuthService;
    notifications: NotificationsService;
  },
  user: ProfileUserRecord,
): Promise<{ session: AuthResult; pendingNotifications: PublishedNotification[] }> {
  const sessionsValidAfter = await deps.tokensService.endAllSessions(user.userId, tx);
  const session = await deps.authService.issueFreshSession(
    { ...user, sessionsValidAfter, avatarUpdatedAt: user.avatarUpdatedAt ?? null },
    user.roleName,
    tx,
  );
  const pendingNotifications = await deps.notifications.createInTx(
    tx,
    buildSecurityNotificationInput(user.userId, NOTIFICATION_EVENT_TYPE.SECURITY_SESSIONS_REVOKED),
  );

  return { session, pendingNotifications };
}

export async function changePasswordWithNotificationInTx(
  tx: Transaction,
  deps: {
    passwordService: PasswordService;
    passwordLinks: PasswordLinksService;
    tokensService: TokensService;
    authService: AuthService;
    notifications: NotificationsService;
  },
  userId: number,
  dto: ChangePasswordDto,
): Promise<{ session: AuthResult; pendingNotifications: PublishedNotification[] }> {
  const user = await lockActiveProfileUser(tx, userId);

  if (user.passwordHash === null) {
    throw new BadRequestException(PROFILE_MESSAGES.PASSWORD_NOT_SET);
  }
  if (!(await deps.passwordService.verify(user.passwordHash, dto.currentPassword))) {
    throw new ForbiddenException(PROFILE_MESSAGES.CURRENT_PASSWORD_INVALID);
  }
  if (await deps.passwordService.verify(user.passwordHash, dto.newPassword)) {
    throw new BadRequestException(PROFILE_MESSAGES.PASSWORD_UNCHANGED);
  }

  const { session, pendingNotifications } = await issuePasswordSessionWithNotificationInTx(
    tx,
    deps,
    user,
    dto.newPassword,
    NOTIFICATION_EVENT_TYPE.SECURITY_PASSWORD_CHANGED,
  );

  return { session, pendingNotifications };
}
