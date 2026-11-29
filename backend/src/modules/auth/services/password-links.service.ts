import { Inject, Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { TOKEN_KIND } from '@/common/enums/token-kind.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { passwordResetTokens, users } from '@/database/schema';
import { NotificationsService } from '@/modules/notifications/services/notifications.service';
import type { PublishedNotification } from '@/modules/notifications/types/notifications.types';
import { buildSecurityNotificationInput } from '@/modules/notifications/utils/security-notification';
import { RealtimeEventsService } from '@/modules/realtime/services/realtime-events.service';
import type { UserWithRole } from '@/modules/users/types/users.types';
import {
  PASSWORD_LINK_LOG_MESSAGES as LOG,
  PASSWORD_LINK_ROLES,
  PASSWORD_LINK_TOKEN_BYTES,
  PASSWORD_LINK_TOKEN_PATTERN,
  PASSWORD_LINK_TTL_MS,
} from '../constants/password-links.constants';
import type {
  IssuedPasswordLink,
  IssuePasswordLinkInput,
  PasswordLinkInfo,
} from '../types/password-links.types';
import { isInvitedStaff } from '../utils/invited-staff';
import { generateOpaqueToken, hashOpaqueToken } from '../utils/opaque-token';
import {
  findActivePasswordLinkRow,
  lockActivePasswordToken,
  lockPasswordLinkUser,
} from '../utils/password-link-queries';
import { TokensService } from './tokens.service';

const NOW = sql`now()`;

export function isWellFormedLinkToken(token: string): boolean {
  return PASSWORD_LINK_TOKEN_PATTERN.test(token);
}

@Injectable()
export class PasswordLinksService {
  private readonly logger = new Logger(PasswordLinksService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly tokens: TokensService,
    private readonly realtime: RealtimeEventsService,
    private readonly notifications: NotificationsService,
  ) {}

  async issue(tx: Transaction, input: IssuePasswordLinkInput): Promise<IssuedPasswordLink> {
    if (input.kind === TOKEN_KIND.RECOVERY && !input.targetEmail) {
      throw new InternalServerErrorException();
    }

    const token = generateOpaqueToken(PASSWORD_LINK_TOKEN_BYTES);
    const expiresAt = new Date(Date.now() + PASSWORD_LINK_TTL_MS[input.kind]);
    const values = {
      userId: input.userId,
      kind: input.kind,
      createdBy: input.createdBy,
      tokenHash: hashOpaqueToken(token),
      expiresAt,
      ...(input.targetEmail !== undefined ? { targetEmail: input.targetEmail } : {}),
    };

    await this.invalidateAll(tx, input.userId);
    await tx.insert(passwordResetTokens).values(values);
    this.logger.log(`${LOG.ISSUED}: user ${input.userId}, ${input.kind}`);

    return { token, expiresAt };
  }

  async findActive(token: string): Promise<PasswordLinkInfo | null> {
    if (!isWellFormedLinkToken(token)) {
      return null;
    }

    const row = await findActivePasswordLinkRow(this.db, token);
    const role = PASSWORD_LINK_ROLES.find((allowed) => allowed === row?.role);

    if (!row || !role) {
      return null;
    }

    const isPendingRecovery =
      row.kind === TOKEN_KIND.RECOVERY &&
      isInvitedStaff({
        passwordHash: row.passwordHash,
        lastLoginAt: row.lastLoginAt,
        deletedAt: row.deletedAt,
        roleName: role,
      } as UserWithRole);

    return isPendingRecovery
      ? null
      : { kind: row.kind, firstName: row.firstName, email: row.email, role };
  }

  async setPassword(token: string, passwordHash: string): Promise<UserWithRole | null> {
    if (!isWellFormedLinkToken(token)) {
      return null;
    }

    const tokenHash = hashOpaqueToken(token);
    const { user, pendingNotifications } = await this.db.transaction((tx) =>
      this.consumeInTx(tx, tokenHash, passwordHash),
    );

    if (user) {
      this.realtime.disconnectUser(user.userId);
      this.notifications.publish(pendingNotifications);
    }

    this.logger.log(user ? `${LOG.USED}: user ${user.userId}` : LOG.REJECTED);

    return user;
  }

  async invalidateAll(tx: Transaction, userId: number): Promise<void> {
    await tx
      .update(passwordResetTokens)
      .set({ usedAt: NOW })
      .where(and(eq(passwordResetTokens.userId, userId), isNull(passwordResetTokens.usedAt)));
  }

  private async consumeInTx(
    tx: Transaction,
    tokenHash: string,
    passwordHash: string,
  ): Promise<{ user: UserWithRole | null; pendingNotifications: PublishedNotification[] }> {
    const locked = await lockPasswordLinkUser(tx, tokenHash);
    const activeToken = locked
      ? await lockActivePasswordToken(tx, tokenHash, locked.user, locked.roleName)
      : null;

    if (!locked || !activeToken) {
      return { user: null, pendingNotifications: [] };
    }

    const [updated] = await tx
      .update(users)
      .set({ passwordHash, emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())` })
      .where(eq(users.userId, locked.user.userId))
      .returning();

    await this.invalidateAll(tx, locked.user.userId);
    const sessionsValidAfter = await this.tokens.endAllSessions(locked.user.userId, tx);
    const securityEventType =
      activeToken.kind === TOKEN_KIND.RECOVERY
        ? NOTIFICATION_EVENT_TYPE.SECURITY_PASSWORD_RECOVERED
        : activeToken.kind === TOKEN_KIND.RESET
          ? NOTIFICATION_EVENT_TYPE.SECURITY_PASSWORD_RESET_COMPLETED
          : null;
    const pendingNotifications =
      securityEventType !== null
        ? await this.notifications.createInTx(
            tx,
            buildSecurityNotificationInput(
              locked.user.userId,
              securityEventType,
              activeToken.resetTokenId,
            ),
          )
        : [];

    return {
      user: { ...updated, sessionsValidAfter, roleName: locked.roleName },
      pendingNotifications,
    };
  }
}
