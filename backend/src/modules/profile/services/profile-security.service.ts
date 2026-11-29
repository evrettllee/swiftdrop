import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { withLockConflict } from '@/common/database/lock-conflict';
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
import { RealtimeEventsService } from '@/modules/realtime/services/realtime-events.service';
import { PROFILE_LOG_MESSAGES as LOG, PROFILE_MESSAGES } from '../constants/profile.constants';
import type { ChangePasswordDto, EndOtherSessionsDto } from '../dto/profile-security.dto';
import type { ProfileActionMessageResponse, ProfileResponse } from '../types/profile.types';
import { verifyRecentIdentityInTx } from '../utils/profile-identity-check';
import { lockActiveProfileUser } from '../utils/profile-queries';
import { applyNewPasswordInTx } from '../utils/profile-security-transactions';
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
  ) {}

  async changePassword(
    userId: number,
    dto: ChangePasswordDto,
    response: Response,
  ): Promise<ProfileActionMessageResponse> {
    const session = await this.inLockedTx(userId, async (tx) => {
      const user = await lockActiveProfileUser(tx, userId);
      if (user.passwordHash === null) {
        throw new BadRequestException(PROFILE_MESSAGES.PASSWORD_NOT_SET);
      }
      if (!(await this.passwordService.verify(user.passwordHash, dto.currentPassword))) {
        throw new ForbiddenException(PROFILE_MESSAGES.CURRENT_PASSWORD_INVALID);
      }
      if (await this.passwordService.verify(user.passwordHash, dto.newPassword)) {
        throw new BadRequestException(PROFILE_MESSAGES.PASSWORD_UNCHANGED);
      }

      const updatedRecord = await applyNewPasswordInTx(tx, this.txDeps(), user, dto.newPassword);

      return this.authService.issueFreshSession(updatedRecord, user.roleName, tx);
    });

    this.commitSession(userId, response, session, LOG.PASSWORD_CHANGED);

    return { message: PROFILE_MESSAGES.PASSWORD_CHANGED };
  }

  async setInitialPassword(
    userId: number,
    dto: SetPasswordDto,
    request: Request,
    response: Response,
  ): Promise<ProfileResponse> {
    const { session, profile } = await this.inLockedTx(userId, async (tx) => {
      const user = await lockActiveProfileUser(tx, userId);
      if (user.passwordHash !== null) {
        throw new ConflictException(PROFILE_MESSAGES.PASSWORD_ALREADY_SET);
      }
      const allowed = await this.reauthService.consumeGrantInTx(tx, {
        userId,
        sourceEmail: user.email,
        request,
        operation: REAUTH_OPERATION.SET_PASSWORD,
      });
      if (!allowed) {
        throw new ForbiddenException(PROFILE_MESSAGES.REAUTH_REQUIRED);
      }

      const updatedRecord = await applyNewPasswordInTx(tx, this.txDeps(), user, dto.password);

      return {
        session: await this.authService.issueFreshSession(updatedRecord, user.roleName, tx),
        profile: await this.profileService.assembleProfile(tx, updatedRecord),
      };
    });

    this.commitSession(userId, response, session, LOG.INITIAL_PASSWORD_SET);

    return profile;
  }

  async endOtherSessions(
    userId: number,
    dto: EndOtherSessionsDto,
    request: Request,
    response: Response,
  ): Promise<ProfileActionMessageResponse> {
    const session = await this.inLockedTx(userId, async (tx) => {
      const user = await lockActiveProfileUser(tx, userId);
      await verifyRecentIdentityInTx(
        tx,
        { passwordService: this.passwordService, reauthService: this.reauthService },
        user,
        { currentPassword: dto.currentPassword, request, operation: REAUTH_OPERATION.END_SESSIONS },
      );
      const sessionsValidAfter = await this.tokensService.endAllSessions(userId, tx);

      return this.authService.issueFreshSession({ ...user, sessionsValidAfter }, user.roleName, tx);
    });

    this.commitSession(userId, response, session, LOG.OTHER_SESSIONS_ENDED);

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
    };
  }

  private commitSession(
    userId: number,
    response: Response,
    session: AuthResult,
    logMessage: string,
  ): void {
    this.realtime.disconnectUser(userId);
    this.authCookies.clearReauthGrant(response);
    this.authCookies.setSession(response, session);
    this.logger.log(`${logMessage}: user ${userId}`);
  }
}
