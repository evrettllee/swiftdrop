import { Inject, Injectable, Logger } from '@nestjs/common';
import type { OAuthProvider } from '@/common/enums/oauth-provider.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import type { Request, Response } from 'express';
import { UsersService } from '@/modules/users/services/users.service';
import type { UserWithRole } from '@/modules/users/types/users.types';
import {
  isActiveOAuthLinkMethod,
  OAUTH_LINK_CONFIRMATION_METHOD,
  OAUTH_LINK_COOKIE_SEPARATOR,
  OAUTH_LINK_ERROR_CODES,
  OAUTH_LINK_LOG_MESSAGES as LOG,
  OAUTH_LINK_MESSAGES,
  OAUTH_LINK_TOKEN_BYTES,
  OAUTH_LINK_TTL_MS,
  type OAuthLinkConfirmationMethod,
} from '../constants/oauth-link.constants';
import type { OAuthProfile } from '../types/auth.types';
import { maskEmail } from '../utils/mask-email';
import {
  assertValidPendingLinkRow,
  buildLinkUnauthorized,
  parsePendingLinkCookie,
} from '../utils/oauth-link-cookie';
import {
  consumeLinkRequestByIdInTx,
  consumePendingOAuthLinkByTokenInTx,
  findPendingLinkRow,
  getOtpResendAvailableAt,
  insertPendingOAuthLinkInTx,
  resolveLinkConfirmationMethod,
} from '../utils/oauth-link-queries';
import { assertClientEligibleForOAuthLink } from '../utils/oauth-link-transactions';
import { generateOpaqueToken, hashOpaqueToken } from '../utils/opaque-token';
import { AuthCookiesService } from './auth-cookies.service';
import { OAuthLinkOtpService } from './oauth-link-otp.service';

export type PendingOAuthLinkState = {
  provider: OAuthProvider;
  confirmationMethod: OAuthLinkConfirmationMethod;
  maskedEmail: string;
  expiresAt: string;
  otpSent: boolean;
  otpSentAt: string | null;
  resendAvailableAt: string | null;
  otpDeliveryFailed: boolean;
};

@Injectable()
export class OAuthLinkService {
  private readonly logger = new Logger(OAuthLinkService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly usersService: UsersService,
    private readonly authCookies: AuthCookiesService,
    private readonly oauthLinkOtp: OAuthLinkOtpService,
  ) {}

  async createPendingLink(
    response: Response,
    user: UserWithRole,
    profile: OAuthProfile,
  ): Promise<void> {
    const token = generateOpaqueToken(OAUTH_LINK_TOKEN_BYTES);
    const binding = generateOpaqueToken(OAUTH_LINK_TOKEN_BYTES);
    const now = new Date();
    const confirmationMethod = resolveLinkConfirmationMethod(user);
    const params = {
      tokenHash: hashOpaqueToken(token),
      browserBindingHash: hashOpaqueToken(binding),
      userId: user.userId,
      provider: profile.provider,
      providerUserId: profile.providerUserId,
      sourceEmail: user.email,
      confirmationMethod,
      expiresAt: new Date(now.getTime() + OAUTH_LINK_TTL_MS),
    };
    const inserted = await this.db.transaction((tx) => insertPendingOAuthLinkInTx(tx, params, now));
    this.authCookies.setOAuthLinkPending(
      response,
      `${token}${OAUTH_LINK_COOKIE_SEPARATOR}${binding}`,
    );
    this.logger.log(`${LOG.PENDING_CREATED}: user ${user.userId}, ${profile.provider}`);
    if (confirmationMethod === OAUTH_LINK_CONFIRMATION_METHOD.OTP) {
      await this.oauthLinkOtp.deliverInitialOtpBestEffort(inserted.linkRequestId);
    }
  }

  async getPendingState(request: Request): Promise<PendingOAuthLinkState> {
    const creds = parsePendingLinkCookie(this.authCookies.getOAuthLinkPending(request));
    const row = await findPendingLinkRow(this.db, creds.tokenHash);
    const activeRow = assertValidPendingLinkRow(row, creds.browserBindingHash);
    if (!isActiveOAuthLinkMethod(activeRow.confirmationMethod)) {
      await consumeLinkRequestByIdInTx(this.db, activeRow.linkRequestId);
      throw buildLinkUnauthorized(
        OAUTH_LINK_ERROR_CODES.PENDING_EXPIRED,
        OAUTH_LINK_MESSAGES.PENDING_EXPIRED,
      );
    }
    const user = assertClientEligibleForOAuthLink(
      await this.usersService.findAnyById(activeRow.userId),
    );
    if (user.email !== activeRow.sourceEmail) {
      await consumeLinkRequestByIdInTx(this.db, activeRow.linkRequestId);
      throw buildLinkUnauthorized(
        OAUTH_LINK_ERROR_CODES.PENDING_EXPIRED,
        OAUTH_LINK_MESSAGES.PENDING_EXPIRED,
      );
    }
    const resendAvailableAt = getOtpResendAvailableAt(activeRow);
    const otpSent = activeRow.otpHash !== null;
    return {
      provider: activeRow.provider,
      confirmationMethod:
        user.emailVerifiedAt === null
          ? OAUTH_LINK_CONFIRMATION_METHOD.VERIFY_EMAIL_FIRST
          : OAUTH_LINK_CONFIRMATION_METHOD.OTP,
      maskedEmail: maskEmail(user.email),
      expiresAt: activeRow.expiresAt.toISOString(),
      otpSent,
      otpSentAt: activeRow.otpSentAt ? activeRow.otpSentAt.toISOString() : null,
      resendAvailableAt: resendAvailableAt ? resendAvailableAt.toISOString() : null,
      otpDeliveryFailed: !otpSent && activeRow.otpSentAt !== null,
    };
  }

  async cancelPendingLink(request: Request, response: Response): Promise<void> {
    const raw = this.authCookies.getOAuthLinkPending(request);
    this.authCookies.clearOAuthLinkPending(response);
    if (!raw) return;
    const creds = parsePendingLinkCookie(raw);
    await this.db.transaction((tx) =>
      consumePendingOAuthLinkByTokenInTx(tx, creds.tokenHash, creds.browserBindingHash),
    );
    this.logger.log(LOG.PENDING_CANCELLED);
  }
}
