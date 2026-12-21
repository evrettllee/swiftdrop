import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { Response } from 'express';
import { GLOBAL_PREFIX } from '@/common/constants/http.constants';
import { withLockConflict } from '@/common/database/lock-conflict';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import type { OAuthProvider } from '@/common/enums/oauth-provider.enum';
import { REAUTH_OPERATION } from '@/common/enums/reauth-operation.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { userOauthAccounts } from '@/database/schema';
import {
  OAUTH_LINK_ERROR_CODES,
  OAUTH_LINK_LOG_MESSAGES as LOG,
  OAUTH_LINK_MESSAGES,
} from '@/modules/auth/constants/oauth-link.constants';
import { AUTH_ROUTES } from '@/modules/auth/constants/routes.constants';
import type {
  StartProfileOAuthLinkDto,
  UnlinkProfileOAuthDto,
} from '@/modules/auth/dto/oauth-link.dto';
import { AuthCookiesService } from '@/modules/auth/services/auth-cookies.service';
import { OAuthProfileLinkService } from '@/modules/auth/services/oauth-profile-link.service';
import { ReauthService } from '@/modules/auth/services/reauth.service';
import type { AuthenticatedRequest } from '@/modules/auth/types/auth.types';
import { NotificationsService } from '@/modules/notifications/services/notifications.service';
import { buildOAuthSecurityNotificationInput } from '@/modules/notifications/utils/security-notification';
import { PROFILE_LOG_MESSAGES, PROFILE_MESSAGES } from '../constants/profile.constants';
import type { ProfileResponse } from '../types/profile.types';
import { findLinkedOAuthProviders, verifyClientIdentityInTx } from '../utils/profile-oauth-queries';
import { ProfileService } from './profile.service';

export type ProfileOAuthStartResponse = { redirectUrl: string };

@Injectable()
export class ProfileOAuthService {
  private readonly logger = new Logger(ProfileOAuthService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly profileService: ProfileService,
    private readonly reauthService: ReauthService,
    private readonly authCookies: AuthCookiesService,
    private readonly oauthProfileLink: OAuthProfileLinkService,
    private readonly notifications: NotificationsService,
  ) {}

  async startLink(
    userId: number,
    provider: OAuthProvider,
    dto: StartProfileOAuthLinkDto,
    request: AuthenticatedRequest,
    response: Response,
  ): Promise<ProfileOAuthStartResponse> {
    await this.inLockedTx(userId, async (tx) => {
      await verifyClientIdentityInTx(
        tx,
        { reauthService: this.reauthService },
        userId,
        undefined,
        request,
        REAUTH_OPERATION.LINK_OAUTH,
      );
      const linked = await findLinkedOAuthProviders(tx, userId);
      if (linked.includes(provider)) {
        throw new ConflictException({
          code: OAUTH_LINK_ERROR_CODES.ALREADY_LINKED,
          message: OAUTH_LINK_MESSAGES.ALREADY_LINKED,
        });
      }
      if (!request.authSessionId) {
        throw new ForbiddenException({
          code: OAUTH_LINK_ERROR_CODES.SESSION_MISMATCH,
          message: OAUTH_LINK_MESSAGES.SESSION_MISMATCH,
        });
      }
      this.authCookies.setOAuthLinkInit(
        response,
        this.oauthProfileLink.issueLinkInitToken(provider, userId, request.authSessionId),
      );
    });

    this.authCookies.clearReauthGrant(response);
    return { redirectUrl: `/${GLOBAL_PREFIX}/${AUTH_ROUTES.BASE}/${provider}/link` };
  }

  async unlinkProvider(
    userId: number,
    provider: OAuthProvider,
    dto: UnlinkProfileOAuthDto,
    request: AuthenticatedRequest,
    response: Response,
  ): Promise<ProfileResponse> {
    const { profile, pendingNotifications } = await this.inLockedTx(userId, async (tx) => {
      const user = await verifyClientIdentityInTx(
        tx,
        { reauthService: this.reauthService },
        userId,
        undefined,
        request,
        REAUTH_OPERATION.UNLINK_OAUTH,
      );
      const linked = await findLinkedOAuthProviders(tx, userId);
      if (!linked.includes(provider)) {
        throw new BadRequestException({
          code: OAUTH_LINK_ERROR_CODES.PENDING_NOT_FOUND,
          message: OAUTH_LINK_MESSAGES.PENDING_NOT_FOUND,
        });
      }
      if ((user.passwordHash !== null ? 1 : 0) + (linked.length - 1) < 1) {
        throw new ConflictException({
          code: OAUTH_LINK_ERROR_CODES.LAST_METHOD,
          message: OAUTH_LINK_MESSAGES.LAST_METHOD,
        });
      }
      await tx
        .delete(userOauthAccounts)
        .where(and(eq(userOauthAccounts.userId, userId), eq(userOauthAccounts.provider, provider)));
      const notifications = await this.notifications.createInTx(
        tx,
        buildOAuthSecurityNotificationInput(
          userId,
          NOTIFICATION_EVENT_TYPE.SECURITY_OAUTH_UNLINKED,
          provider,
        ),
      );
      return {
        profile: await this.profileService.assembleProfile(tx, user),
        pendingNotifications: notifications,
      };
    });

    this.authCookies.clearReauthGrant(response);
    this.notifications.publish(pendingNotifications);
    this.logger.log(`${LOG.PROFILE_UNLINKED}: user ${userId}, ${provider}`);
    return profile;
  }

  private inLockedTx<T>(userId: number, work: (tx: Transaction) => Promise<T>): Promise<T> {
    return withLockConflict(
      () => this.db.transaction(work),
      PROFILE_MESSAGES.PROFILE_BUSY,
      () => this.logger.warn(`${PROFILE_LOG_MESSAGES.USER_BUSY}: user ${userId}`),
    );
  }
}
