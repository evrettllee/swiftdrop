import { Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { eq } from 'drizzle-orm';
import type { Request, Response } from 'express';
import { withLockConflict } from '@/common/database/lock-conflict';
import { ENV_KEYS } from '@/config/env.constants';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { oauthLinkRequests } from '@/database/schema';
import { MailGateway } from '@/integrations/mail/contracts/mail.gateway';
import { ServiceFailuresService } from '@/modules/service-failures/services/service-failures.service';
import { UsersService } from '@/modules/users/services/users.service';
import {
  OAUTH_LINK_CONFIRMATION_METHOD,
  OAUTH_LINK_ERROR_CODES,
  OAUTH_LINK_MESSAGES,
  OAUTH_LINK_RESEND_COOLDOWN_MS,
} from '../constants/oauth-link.constants';
import type { AuthResult } from '../types/auth.types';
import {
  assertVerifiedEmailUser,
  buildLinkBadRequest,
  parsePendingLinkCookie,
  type ParsedPendingCookie,
} from '../utils/oauth-link-cookie';
import { sendOAuthLinkOtpMail } from '../utils/oauth-link-mail';
import { recordFailedLinkAttemptInTx } from '../utils/oauth-link-queries';
import { lockActiveLinkAndUserInTx } from '../utils/oauth-link-transactions';
import {
  computeOAuthLinkOtpDigest,
  generateNumericOtp,
  generateOtpSalt,
  verifyOtpDigest,
} from '../utils/otp';
import { AuthCookiesService } from './auth-cookies.service';
import { OAuthLinkCompletionService, type LinkOutcome } from './oauth-link-completion.service';

export type OAuthLinkOtpResponse = { message: string; expiresAt: string };

@Injectable()
export class OAuthLinkOtpService {
  private readonly logger = new Logger(OAuthLinkOtpService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly config: ConfigService,
    private readonly usersService: UsersService,
    private readonly authCookies: AuthCookiesService,
    private readonly completion: OAuthLinkCompletionService,
    private readonly mail: MailGateway,
    private readonly failures: ServiceFailuresService,
  ) {}

  async requestOtp(request: Request): Promise<OAuthLinkOtpResponse> {
    const creds = parsePendingLinkCookie(this.authCookies.getOAuthLinkPending(request));
    const otpSecret = this.config.getOrThrow<string>(ENV_KEYS.OTP_HMAC_SECRET);
    const issued = await this.db.transaction(async (tx) => {
      const { row, user } = await lockActiveLinkAndUserInTx(tx, creds, (id, t) =>
        this.usersService.lockActiveById(id, t),
      );
      assertVerifiedEmailUser(user);
      if (row.confirmationMethod !== OAUTH_LINK_CONFIRMATION_METHOD.OTP) {
        throw buildLinkBadRequest(
          OAUTH_LINK_ERROR_CODES.METHOD_MISMATCH,
          OAUTH_LINK_MESSAGES.METHOD_MISMATCH,
        );
      }
      if (
        row.otpHash !== null &&
        Date.now() - row.createdAt.getTime() < OAUTH_LINK_RESEND_COOLDOWN_MS
      ) {
        throw buildLinkBadRequest(
          OAUTH_LINK_ERROR_CODES.RESEND_COOLDOWN,
          OAUTH_LINK_MESSAGES.RESEND_COOLDOWN,
        );
      }
      const code = generateNumericOtp();
      const challengeSalt = generateOtpSalt();
      const otpHash = computeOAuthLinkOtpDigest(otpSecret, {
        linkRequestId: row.linkRequestId,
        userId: user.userId,
        sourceEmail: user.email,
        challengeSalt,
        code,
      });
      await tx
        .update(oauthLinkRequests)
        .set({ otpHash, challengeSalt, failedAttempts: 0 })
        .where(eq(oauthLinkRequests.linkRequestId, row.linkRequestId));
      return { user, code, expiresAt: row.expiresAt };
    });
    try {
      await sendOAuthLinkOtpMail(
        { mail: this.mail, failures: this.failures, config: this.config, logger: this.logger },
        { email: issued.user.email, firstName: issued.user.firstName },
        issued.code,
        issued.expiresAt,
      );
    } catch {
      throw new ServiceUnavailableException(OAUTH_LINK_MESSAGES.OTP_DELIVERY_FAILED);
    }
    return { message: OAUTH_LINK_MESSAGES.OTP_SENT, expiresAt: issued.expiresAt.toISOString() };
  }

  async confirmWithOtp(request: Request, response: Response, code: string): Promise<AuthResult> {
    const creds = parsePendingLinkCookie(this.authCookies.getOAuthLinkPending(request));
    const otpSecret = this.config.getOrThrow<string>(ENV_KEYS.OTP_HMAC_SECRET);
    const outcome = await withLockConflict(
      () => this.db.transaction((tx) => this.confirmOtpInTx(tx, creds, otpSecret, code)),
      OAUTH_LINK_MESSAGES.PENDING_NOT_FOUND,
    );
    return this.completion.finalize(response, outcome);
  }

  private async confirmOtpInTx(
    tx: Transaction,
    creds: ParsedPendingCookie,
    otpSecret: string,
    code: string,
  ): Promise<LinkOutcome> {
    const { row, user } = await lockActiveLinkAndUserInTx(tx, creds, (id, t) =>
      this.usersService.lockActiveById(id, t),
    );
    assertVerifiedEmailUser(user);
    if (row.confirmationMethod !== OAUTH_LINK_CONFIRMATION_METHOD.OTP) {
      throw buildLinkBadRequest(
        OAUTH_LINK_ERROR_CODES.METHOD_MISMATCH,
        OAUTH_LINK_MESSAGES.METHOD_MISMATCH,
      );
    }
    if (!row.otpHash || !row.challengeSalt) {
      throw buildLinkBadRequest(
        OAUTH_LINK_ERROR_CODES.OTP_REQUIRED,
        OAUTH_LINK_MESSAGES.OTP_REQUIRED,
      );
    }
    const candidateHash = computeOAuthLinkOtpDigest(otpSecret, {
      linkRequestId: row.linkRequestId,
      userId: user.userId,
      sourceEmail: user.email,
      challengeSalt: row.challengeSalt,
      code,
    });
    return verifyOtpDigest(row.otpHash, candidateHash)
      ? this.completion.completeInTx(tx, row, user)
      : recordFailedLinkAttemptInTx(tx, row, OAUTH_LINK_ERROR_CODES.INVALID_OTP);
  }
}
