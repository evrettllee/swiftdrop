import { ConflictException, ForbiddenException, Inject, Injectable, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { withLockConflict } from '@/common/database/lock-conflict';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { REAUTH_OPERATION } from '@/common/enums/reauth-operation.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import type { SetPasswordDto } from '@/modules/auth/dto/set-password.dto';
import { AuthCookiesService } from '@/modules/auth/services/auth-cookies.service';
import { AuthService } from '@/modules/auth/services/auth.service';
import { PasswordLinksService } from '@/modules/auth/services/password-links.service';
import { PasswordService } from '@/modules/auth/services/password.service';
import { ReauthService } from '@/modules/auth/services/reauth.service';
import { TokensService } from '@/modules/auth/services/tokens.service';
import type { AuthResult } from '@/modules/auth/types/auth.types';
import { NotificationsService } from '@/modules/notifications/services/notifications.service';
import type { PublishedNotification } from '@/modules/notifications/types/notifications.types';
import { RealtimeEventsService } from '@/modules/realtime/services/realtime-events.service';
import { PROFILE_LOG_MESSAGES as LOG, PROFILE_MESSAGES } from '../constants/profile.constants';
import type { ChangePasswordDto, EndOtherSessionsDto } from '../dto/profile-security.dto';
import type { ProfileActionMessageResponse, ProfileResponse } from '../types/profile.types';
import { verifyRecentIdentityInTx } from '../utils/profile-identity-check';
import { lockActiveProfileUser } from '../utils/profile-queries';
import {
  changePasswordWithNotificationInTx,
  issuePasswordSessionWithNotificationInTx,
  revokeOtherSessionsWithNotificationInTx,
} from '../utils/profile-security-transactions';
import { ProfileService } from './profile.service';

@Injectable()
export class ProfileSecurityService {
  private readonly logger = new Logger(ProfileSecurityService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly profileService: ProfileService,
    private readonly passwordService: PasswordService,
    private readonly passwordLinks: PasswordLinksService,
    private readonly reauthService: ReauthService,
    private readonly tokensService: TokensService,
    private readonly authService: AuthService,
    private readonly authCookies: AuthCookiesService,
    private readonly realtime: RealtimeEventsService,
    private readonly notifications: NotificationsService,
  ) {}

  async changePassword(
    userId: number,
    dto: ChangePasswordDto,
    response: Response,
  ): Promise<ProfileActionMessageResponse> {
    const { session, pendingNotifications } = await this.inLockedTx(userId, (tx) =>
      changePasswordWithNotificationInTx(tx, this.txDeps(), userId, dto),
    );
    this.commitSession(userId, response, session, LOG.PASSWORD_CHANGED, pendingNotifications);

    return { message: PROFILE_MESSAGES.PASSWORD_CHANGED };
  }

  async setInitialPassword(
    userId: number,
    dto: SetPasswordDto,
    request: Request,
    response: Response,
  ): Promise<ProfileResponse> {
    const { session, profile, pendingNotifications } = await this.inLockedTx(userId, async (tx) => {
      const user = await lockActiveProfileUser(tx, userId);
      if (user.passwordHash !== null)
        throw new ConflictException(PROFILE_MESSAGES.PASSWORD_ALREADY_SET);
      if (
        !(await this.reauthService.consumeGrantInTx(tx, {
          userId,
          sourceEmail: user.email,
          request,
          operation: REAUTH_OPERATION.SET_PASSWORD,
        }))
      ) {
        throw new ForbiddenException(PROFILE_MESSAGES.REAUTH_REQUIRED);
      }

      const {
        updated,
        session: nextSession,
        pendingNotifications: pending,
      } = await issuePasswordSessionWithNotificationInTx(
        tx,
        this.txDeps(),
        user,
        dto.password,
        NOTIFICATION_EVENT_TYPE.SECURITY_INITIAL_PASSWORD_SET,
      );
      const nextProfile = await this.profileService.assembleProfile(tx, updated);

      return { session: nextSession, profile: nextProfile, pendingNotifications: pending };
    });
    this.commitSession(userId, response, session, LOG.INITIAL_PASSWORD_SET, pendingNotifications);

    return profile;
  }

  async endOtherSessions(
    userId: number,
    dto: EndOtherSessionsDto,
    request: Request,
    response: Response,
  ): Promise<ProfileActionMessageResponse> {
    const { session, pendingNotifications } = await this.inLockedTx(userId, async (tx) => {
      const user = await lockActiveProfileUser(tx, userId);
      await verifyRecentIdentityInTx(
        tx,
        { passwordService: this.passwordService, reauthService: this.reauthService },
        user,
        { currentPassword: dto.currentPassword, request, operation: REAUTH_OPERATION.END_SESSIONS },
      );

      return revokeOtherSessionsWithNotificationInTx(tx, this.txDeps(), user);
    });
    this.commitSession(userId, response, session, LOG.OTHER_SESSIONS_ENDED, pendingNotifications);

    return { message: PROFILE_MESSAGES.OTHER_SESSIONS_ENDED };
  }

  private inLockedTx<T>(userId: number, work: (tx: Transaction) => Promise<T>): Promise<T> {
    return withLockConflict(
      () => this.db.transaction(work),
      PROFILE_MESSAGES.PROFILE_BUSY,
      () => this.logger.warn(`${LOG.USER_BUSY}: user ${userId}`),
    );
  }

  private txDeps() {
    return {
      passwordService: this.passwordService,
      passwordLinks: this.passwordLinks,
      tokensService: this.tokensService,
      authService: this.authService,
      notifications: this.notifications,
    };
  }

  private commitSession(
    userId: number,
    response: Response,
    session: AuthResult,
    logMessage: string,
    pendingNotifications: readonly PublishedNotification[],
  ): void {
    this.realtime.disconnectUser(userId);
    this.authCookies.clearReauthGrant(response);
    this.authCookies.setSession(response, session);
    this.notifications.publish(pendingNotifications);
    this.logger.log(`${logMessage}: user ${userId}`);
  }
}
