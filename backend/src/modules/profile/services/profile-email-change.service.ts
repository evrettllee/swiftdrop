import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { withLockConflict } from '@/common/database/lock-conflict';
import { EMAIL_VERIFICATION_PURPOSE } from '@/common/enums/email-verification-purpose.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { AuthCookiesService } from '@/modules/auth/services/auth-cookies.service';
import { AuthService } from '@/modules/auth/services/auth.service';
import { EmailVerificationService } from '@/modules/auth/services/email-verification.service';
import { PasswordLinksService } from '@/modules/auth/services/password-links.service';
import { PasswordService } from '@/modules/auth/services/password.service';
import { ReauthService } from '@/modules/auth/services/reauth.service';
import { TokensService } from '@/modules/auth/services/tokens.service';
import { emailVerificationError } from '@/modules/auth/utils/email-verification-error';
import { NotificationsService } from '@/modules/notifications/services/notifications.service';
import { RealtimeEventsService } from '@/modules/realtime/services/realtime-events.service';
import { PROFILE_LOG_MESSAGES as LOG, PROFILE_MESSAGES } from '../constants/profile.constants';
import type { RequestEmailChangeDto } from '../dto/email-change.dto';
import type { ProfileEmailChangePendingResponse, ProfileResponse } from '../types/profile.types';
import { confirmEmailChangeInTx } from '../utils/email-change-confirm';
import {
  type EmailChangeTxDeps,
  issueEmailChangeInTx,
  resendEmailChangeInTx,
} from '../utils/email-change-transactions';
import { lockActiveProfileUser } from '../utils/profile-queries';
import { ProfileService } from './profile.service';

@Injectable()
export class ProfileEmailChangeService {
  private readonly logger = new Logger(ProfileEmailChangeService.name);
  private readonly txDeps: EmailChangeTxDeps;

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    profileService: ProfileService,
    passwordService: PasswordService,
    reauthService: ReauthService,
    private readonly emailVerification: EmailVerificationService,
    passwordLinks: PasswordLinksService,
    tokensService: TokensService,
    authService: AuthService,
    private readonly authCookies: AuthCookiesService,
    private readonly realtime: RealtimeEventsService,
    private readonly notifications: NotificationsService,
  ) {
    this.txDeps = {
      profileService,
      passwordService,
      reauthService,
      emailVerification,
      passwordLinks,
      tokensService,
      authService,
      notifications: this.notifications,
    };
  }

  async request(
    userId: number,
    dto: RequestEmailChangeDto,
    request: Request,
    response: Response,
  ): Promise<ProfileEmailChangePendingResponse> {
    const issued = await this.inLockedTx(userId, (tx) =>
      issueEmailChangeInTx(tx, this.txDeps, userId, dto, request),
    );

    if (issued.usedGrant) {
      this.authCookies.clearReauthGrant(response);
    }

    await this.emailVerification.deliverOtpOrThrow(
      { userId, email: dto.newEmail, firstName: issued.firstName },
      issued.otp,
      EMAIL_VERIFICATION_PURPOSE.CHANGE_EMAIL,
    );
    this.logger.log(`${LOG.EMAIL_CHANGE_REQUESTED}: user ${userId}`);

    return {
      message: PROFILE_MESSAGES.EMAIL_CHANGE_CODE_SENT,
      pendingEmailChange: {
        targetEmail: dto.newEmail,
        expiresAt: issued.otp.expiresAt.toISOString(),
      },
    };
  }

  async resend(userId: number): Promise<ProfileEmailChangePendingResponse> {
    const issued = await this.inLockedTx(userId, (tx) =>
      resendEmailChangeInTx(tx, this.txDeps, userId),
    );

    await this.emailVerification.deliverOtpOrThrow(
      { userId, email: issued.targetEmail, firstName: issued.firstName },
      issued.otp,
      EMAIL_VERIFICATION_PURPOSE.CHANGE_EMAIL,
    );
    this.logger.log(`${LOG.EMAIL_CHANGE_REQUESTED}: user ${userId}`);

    return {
      message: PROFILE_MESSAGES.EMAIL_CHANGE_CODE_SENT,
      pendingEmailChange: {
        targetEmail: issued.targetEmail,
        expiresAt: issued.otp.expiresAt.toISOString(),
      },
    };
  }

  async confirm(userId: number, code: string, response: Response): Promise<ProfileResponse> {
    const txResult = await this.inLockedTx(userId, (tx) =>
      confirmEmailChangeInTx(tx, this.txDeps, userId, code),
    );

    if (txResult.kind === 'failed') {
      this.logger.log(`${LOG.EMAIL_CHANGE_REJECTED}: user ${userId}, ${txResult.outcome.kind}`);
      throw emailVerificationError(txResult.outcome);
    }

    this.realtime.disconnectUser(userId);
    this.authCookies.clearReauthGrant(response);
    this.authCookies.setSession(response, txResult.session);
    this.notifications.publish(txResult.pendingNotifications);
    this.logger.log(`${LOG.EMAIL_CHANGE_CONFIRMED}: user ${userId}`);

    if (txResult.alert) {
      await this.emailVerification.deliverEmailChangeSecurityAlert(
        userId,
        txResult.alert.previousEmail,
        txResult.alert.firstName,
      );
    }

    return txResult.profile;
  }

  async cancel(userId: number): Promise<ProfileEmailChangePendingResponse> {
    await this.inLockedTx(userId, async (tx) => {
      await lockActiveProfileUser(tx, userId);
      await this.emailVerification.invalidateAll(
        tx,
        userId,
        EMAIL_VERIFICATION_PURPOSE.CHANGE_EMAIL,
      );
    });
    this.logger.log(`${LOG.EMAIL_CHANGE_CANCELLED}: user ${userId}`);

    return { message: PROFILE_MESSAGES.EMAIL_CHANGE_CANCELLED, pendingEmailChange: null };
  }

  private inLockedTx<T>(userId: number, work: (tx: Transaction) => Promise<T>): Promise<T> {
    return withLockConflict(
      () => this.db.transaction(work),
      PROFILE_MESSAGES.PROFILE_BUSY,
      () => this.logger.warn(`${LOG.USER_BUSY}: user ${userId}`),
    );
  }
}
